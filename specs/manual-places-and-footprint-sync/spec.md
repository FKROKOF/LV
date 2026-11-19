# 行程地点手动增补 + 足迹地图同步修复（Spec）

> **第二轮修订（已确认并实施）**：
> 1. 新增地点**按时间插入**而非追加末尾：`src/lib/itinerary.ts` 新增 `timeBlockSortKey`（HH:mm 比较，「未定」视为最大）与 `insertTimeBlock`（同刻稳定插入到同刻块之后）；POST 在移除勾选块后按新时刻插入并重编号。
> 2. **删除放开到全部地点**（AI 生成 + 手动），DELETE 不再限制 `manual`；「编辑」仍仅手动块。PATCH 修改时间时同样按新时刻重排并保持其余块相对顺序。
> 3. 时间字段：**必填 HH:mm + 可选「时间未定，排到当天末尾」**（`unsetTime`），两者都不给时 API 返回 400「请填写时间或选择时间未定」。
> 4. 删除级联：**保留 CheckIn 为历史足迹**（已确认）；单日上限维持 8（已确认）。
> 5. Part 2 第一轮已修复，本轮未改动同步机制。
> 验证：`scripts/tmp-sort-verify.mjs`（已删）接口级 14 项全部 PASS，含 10:00 插入第 2 位、未定排末尾、16:00 改时间重排、删除苏堤后下标对齐且打卡 7→7 保留；数据已恢复（Day 1 四块、11 个 Place）。

- 项目：`d:\homework\ai-trip-planner`（Next.js 14 App Router / Prisma / SQLite）
- 范围：仅功能与数据链路；不触碰视觉层（并行视觉任务负责样式、背景、封面图）
- 子项：Part 2（缺陷修复，先做）→ Part 1（功能新增）
- 既有约束：不改 `src/components/ui`；高德只走 `lib/amap/server.ts`；临时脚本放 `scripts/` 并在完成后删除；UI/文案/错误全中文

---

## 一、摸底结论（已读代码，可直接作为实现依据）

### 1.1 数据结构

| 载体 | 形态 | 读取方式 | 关键点 |
| --- | --- | --- | --- |
| `Itinerary.days` | SQLite `String`，存 `DayPlan[]` JSON | [itinerary.ts](file:///d:/homework/ai-trip-planner/src/lib/itinerary.ts) 的 `parseItineraryDays` → `JSON.parse` | `DayPlan = { dayIndex, theme, timeBlocks[] }`；`TimeBlock = { time, activity, placeName, placeCategory, transportHint, notes }` |
| `Place` | 独立表，一行对应一个时间块 | Prisma 查询，按 `dayIndex + sortOrder` 排序 | 生成时 `sortOrder = 时间块在当日数组中的下标`（[generate/route.ts](file:///d:/homework/ai-trip-planner/src/app/api/trips/generate/route.ts#L58-L68)） |
| 时间线渲染 | [trip-detail.tsx](file:///d:/homework/ai-trip-planner/src/components/trip/trip-detail.tsx#L362-L370) | 用 `dayIndex-blockIndex` 去匹配 `Place` | **JSON 时间块下标必须与 `Place.sortOrder` 一致**，否则地图/联动错位 |
| `CheckIn` | 独立表，含 `lat/lng`（非空） | 足迹页 Server Component 直接 `prisma` 查询 | 与行程地点通过 `tripId + placeName` 关联（`syncByPlace`） |

时间字段格式：AI Prompt 约定 24 小时制 `HH:mm`（[prompt.ts](file:///d:/homework/ai-trip-planner/src/lib/ai/prompt.ts#L26)），Mock 数据同样为 `HH:mm`。

### 1.2 1.4 五个问题的结论（含已确认决策）

1. **数据落点**：**双写**。`Itinerary.days` 追加时间块（保持现有 JSON 结构），同时创建 `Place` 行（`sortOrder = 新时间块下标`）。原因：时间线只读 JSON，地图/路线只读 `Place`，两者靠下标对齐；只写一边会立刻出现「时间线有、地图无」或反之。
   - 不建议只写 JSON：地图 marker、`/api/trips/[id]/route` 都依赖 `Place`。
   - 不建议只写 `Place`：时间线不会显示。
2. **编辑 / 删除**：本轮**支持**（已确认）。仅允许编辑/删除 `manual: true` 的手动地点，AI 生成的时间块不可改。
3. **路线与 marker**：添加后立即参与当日 marker 与路线（`Place` 有坐标即参与）。单日上限 8：**不静默截断**。当「当日已有块数 + 1 > 8」时，表单要求用户勾选需要移除的已有条目，使总数 ≤ 8 后与新增一起提交；不调用 AI 重排，保留剩余条目原顺序与时间。
4. **时间字段**：对齐现有 `HH:mm`，表单用可选 `time` 输入；缺省写入 `"未定"`，并追加到当天末尾。
5. **入口形态**：Daily header 内、`查看当日路线` 左侧的行内「+ 添加地点」`outline` 小按钮，打开 `Dialog`；对现有布局侵入最小。

### 1.3 Part 2 四层定位结论

1. **数据层：正常（否）**。库中 `CheckIn` 有新记录，`lat/lng` 非空；详情页打卡走 `POST /api/footprints`（`syncByPlace`）能正确 upsert 并回写 `Trip.isVisited`。
2. **接口层：正常（否）**。`/api/footprints` 只有 `POST`，足迹页不调用接口，而是 Server Component 直接查 `prisma`，每次请求都会读最新库。
3. **服务端 / 路由缓存层：存在问题（是）**。全库无 `revalidatePath`；行程详情打卡成功后只有 `router.refresh()`（[trip-detail.tsx](file:///d:/homework/ai-trip-planner/src/components/trip/trip-detail.tsx#L555-L566)），只刷新当前路由，`/footprints`、`/footprints/timeline`、`/dashboard` 仍可能命中 Next.js 客户端 Router Cache，导致页面显示旧数据。
4. **地图组件层：存在问题（是）**。[footprints-map.tsx](file:///d:/homework/ai-trip-planner/src/components/footprints/footprints-map.tsx#L61-L150) 只在 `[retryToken]` 的 effect 中创建一次 marker / polyline，props（`places`、`routes`）变化后不会清除重绘；即使服务端数据已更新，地图仍显示旧光点。

**根因判断**：
- 主因 A：打卡后未使足迹相关路由缓存失效（客户端 Router Cache 命中旧 RSC payload）。
- 主因 B：足迹地图 overlay 只初始化一次，数据变化不重绘。
- 不是 `syncByPlace` 匹配规则问题；不涉及「地点名变化导致旧 CheckIn 残留」的产品规则争议（用户已确认旧足迹保留为历史）。切换方案不删除 `CheckIn`，本任务保持该行为。

---

## 二、Part 2 修复方案（先实施）

### 2.1 新增 Server Action

新增 `src/app/actions.ts`：

```ts
"use server";

import { revalidatePath } from "next/cache";

/** 打卡 / 足迹数据变更后，失效足迹与行程列表的路由缓存 */
export async function revalidateFootprintViews() {
  revalidatePath("/footprints");
  revalidatePath("/footprints/timeline");
  revalidatePath("/dashboard");
}
```

### 2.2 打卡弹窗成功后触发失效

[check-in-dialog.tsx](file:///d:/homework/ai-trip-planner/src/components/footprints/check-in-dialog.tsx#L144-L152) 在 `response.ok` 后、`onSaved()` 前 `await revalidateFootprintViews()`。
覆盖：行程详情打卡、足迹页新增/编辑打卡（同一组件）。

### 2.3 足迹删除 / 加照片后触发失效

- [footprint-detail.tsx](file:///d:/homework/ai-trip-planner/src/components/footprints/footprint-detail.tsx#L110-L168)：删除成功、照片 PATCH 成功后调用 `revalidateFootprintViews()`，再 `router.refresh()`。
- [footprint-timeline.tsx](file:///d:/homework/ai-trip-planner/src/components/footprints/footprint-timeline.tsx#L101-L122)：删除成功后同上。
目的：保证「足迹页新增照片 → 行程页显示已打卡」的双向同步不回退。

### 2.4 地图 overlay 数据驱动重绘

[footprints-map.tsx](file:///d:/homework/ai-trip-planner/src/components/footprints/footprints-map.tsx) 重构为两段式：

1. **初始化 effect**（依赖 `[retryToken]`，保持现状）：创建 `AMap.Map`、Scale/ToolBar，保存 `AMap` 命名空间到 `amapRef`，`setStatus("ready")`；不在此处绘制 marker。
2. **新增 overlay 同步 effect**（依赖 `[places, routes, status]`）：
   - `status !== "ready"` 或 map/AMap 未就绪时直接返回；
   - 先 `overlaysRef.current.forEach((item) => map.remove(item))` 清空旧 overlay；
   - 重新绘制 `routes`（虚线 polyline + 交通方式标签）与 `places`（`fp-marker`，点击回调走 `selectRef.current`）；
   - 收集到 `overlaysRef.current`；
   - 不自动 `setFitView`（保持原初始中国视野行为，`定位全部` 按钮仍可手动 fit）。
3. 卸载时清空 `overlaysRef`，地图 `destroy` 逻辑不变。

结果：服务端刷新带来新 `places/routes` props 时，marker 与统计同步更新；重试加载逻辑不变。

---

## 三、Part 1 实现方案

### 3.1 类型扩展（仅 JSON，不动 Prisma schema）

[src/lib/ai/schema.ts](file:///d:/homework/ai-trip-planner/src/lib/ai/schema.ts#L5-L12)：

```ts
export type TimeBlock = {
  time: string;
  activity: string;
  placeName: string;
  placeCategory: PlaceCategory;
  transportHint: string;
  notes: string;
  /** 用户手动补充的地点（AI 生成块无此字段） */
  manual?: boolean;
};
```

> `TRIP_PLAN_JSON_SCHEMA` 与解析/校验逻辑**不改**；AI 生成链路的「每天 ≥3 块 / 必须有餐饮」校验只作用于生成，不作用于手动补充。

### 3.2 新增 API：`POST /api/trips/[id]/places`

文件：`src/app/api/trips/[id]/places/route.ts`

鉴权：`getServerSession(authOptions)`，未登录 `401 { error: "请先登录" }`。

请求体：

```jsonc
{
  "dayIndex": 1,              // 必填，正整数
  "name": "河坊街",            // 必填，trim 后 1~60 字
  "category": "food",         // 必填：attraction | food | transport | hotel
  "time": "20:00",            // 可选，HH:mm；缺省 "未定"
  "notes": "夜市小吃",          // 可选，≤500
  "removeIndexes": [2, 3]     // 可选：为满足 ≤8 需移除的当日块下标
}
```

处理顺序：

1. 校验参数；非法返回 `400 { error }`。
2. `trip.findFirst({ where: { id, userId } })`，含 `destination` 与 `itineraries`；无则 `404 { error: "行程不存在" }`。
3. 取 `isSelected` 方案，缺省第一个；无方案 `400 { error: "该行程还没有方案" }`。
4. `parseItineraryDays(itinerary.days)`，按 `dayIndex` 找到当天；找不到 `400 { error: "当天不存在" }`。
5. 校验 `removeIndexes`：整数、去重、范围合法；否则 `400`。
6. 容量：`final = blocks.length - remove.length + 1`；`final > 8` 时返回
   `400 { error: "当天安排已达上限（8 个），请选择要移除的地点", code: "DAY_CAPACITY" }`。
7. 地理编码：`geocodePlace(name, trip.destination)`；捕获 `AmapNotConfiguredError` / `AmapUpstreamError` → 坐标为空，降级文字地址，**不报错**（`geocoded: false`）。
8. 事务：
   - 保留块（记录原下标）+ 追加新块 `{ time, activity: name, placeName: name, placeCategory: category, transportHint: "", notes, manual: true }`；
   - 删除被移除块对应的 `Place`；
   - 对保留且有 `Place` 的块按新下标更新 `sortOrder`；
   - 新建 `Place`（`sortOrder = 新块下标`，带坐标/地址/`amapPoiId`）；
   - 写回 `Itinerary.days = JSON.stringify(newDays)`。
9. `revalidatePath("/trips/[id]")` 对应实际路径与 `/dashboard`（服务端动作内直接 `revalidatePath`）。
10. 返回 `{ place: {...}, geocoded }`。

### 3.3 新增 API：`PATCH/DELETE /api/trips/[id]/places/[placeId]`

文件：`src/app/api/trips/[id]/places/[placeId]/route.ts`

共同校验：`Place` 必须属于当前用户行程；`itinerary.days` 中 `timeBlocks[place.sortOrder].manual === true`，否则
`400 { error: "该地点由方案生成，暂不支持修改" }`。

- `PATCH`：body `{ name?, category?, time?, notes? }`。
  - 名称变化时清空旧坐标并重新 `geocodePlace`（失败降级为空，不报错），同步更新 `Place.name/category/notes/lat/lng/address/amapPoiId` 与 JSON 块 `activity/placeName/placeCategory/time/notes`。
  - 名称未变则不动坐标（避免多余高德调用）。
- `DELETE`：删除 JSON 块与 `Place` 行；对同日剩余 `Place` 重新编号 `sortOrder` 以匹配新下标。
- 两者成功后 `revalidatePath` 行程详情与 `/dashboard`。

### 3.4 新增前端组件：`src/components/trip/place-dialog.tsx`

`"use client"`，使用现有 `ui/dialog`、`ui/input`、`ui/textarea`、`ui/button`、`ui/label`，沿用全站 token。

Props：

```ts
type PlaceDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  dayIndex: number;
  dayTheme: string;
  mode: "create" | "edit";
  editing?: {
    placeId: string;
    name: string;
    category: string;
    time: string;
    notes: string;
  } | null;
  /** 当日现有时间块，用于满 8 个时的移除勾选 */
  blocks: { time: string; activity: string; placeName: string; category: string }[];
  onSaved: () => void;
};
```

表单字段：
- 地点名称（必填，≤60）
- 类别（必选，`attraction | food | transport | hotel`，中文标签沿用 `CATEGORY_META`）
- 时间（可选 `<input type="time">`；留空 = 追加到末尾，显示「未定」）
- 备注（可选，≤500）

容量交互（仅 create 且 `blocks.length >= 8`）：
- 展示「当天已有 N 个地点，需至少移除 M 个」；
- 列出当日全部时间块复选框（`时间 · 地点名`）；
- 未选够 M 个时提交按钮禁用并提示；
- 提交时携带 `removeIndexes`。

提交：`POST/PATCH` → toast → `onOpenChange(false)` → `onSaved()`。

### 3.5 行程详情接入

[trip-detail.tsx](file:///d:/homework/ai-trip-planner/src/components/trip/trip-detail.tsx)：

1. Day header 中 `查看当日路线` 左侧新增：
   `Button variant="outline" size="sm"`，`Plus` 图标 + 「添加地点」，打开 `PlaceDialog(mode="create", dayIndex)`。
2. 时间块为 `block.manual === true` 时，在 meta 行追加两个小按钮：
   - 「编辑」（`Pencil`）→ 打开 `PlaceDialog(mode="edit")`；
   - 「删除」（`Trash2`）→ 打开确认 `Dialog`，确认后 `DELETE`，toast，刷新。
   - 仅手动地点出现，AI 生成块不出现。
3. `handlePlaceSaved(dayIndex)`：
   - `router.refresh()`；
   - 若 `route?.dayIndex === dayIndex`，静默重取路线（复用 `loadRoute`，新增 `{ silent }` 参数避免重复 toast）；
   - 地图 markers 由 `places` props 驱动，refresh 后自动更新。
4. 删除确认后同样执行上述刷新；若删除的是当前已打卡地点，`CheckIn` 按既有规则保留（历史足迹，不在此处删除）。

### 3.6 路线 API 无需改动

`/api/trips/[id]/route` 已按 `sortOrder` 取前 8 并自动补齐坐标；本任务保证单日 ≤8，因此不会截断手动地点。

---

## 四、明确不做

- 不改 `lib/ai/*` 生成链路、Prompt、生成校验规则、方案选择流程。
- 不改 `syncByPlace` 匹配规则（`tripId + placeName + userId`）。
- 不改 Prisma schema（仅 JSON 增加 `manual` 可选字段）。
- 不绕过 `lib/amap/server.ts`；不移除 geocode → `/v5/place/text` 降级。
- 不改视觉层（颜色、背景、封面、动效、装饰）；新 UI 仅复用现有 token 与 `ui` 组件。
- 不删除切换方案 / 重新生成后产生的历史 `CheckIn`。
- 不整页强制刷新掩盖缓存问题。

---

## 五、验证方案

### 5.1 静态检查

```bash
npx tsc --noEmit
npm run lint
```

### 5.2 Part 2 手工回归

1. 登录 `13800138000 / 123456`，进入 `/trips/cmwljmdrg0002v6dcbc9yk5we`。
2. 时间线对某地点打卡（新地点或改坐标）→ 立即跳 `/footprints`：地图出现新光点、顶部统计站点数 +1；`/footprints/timeline` 同步。
3. 足迹页新增照片 → 返回行程详情：该地点显示「已传 N 张」。
4. 足迹页删除打卡 → 地图光点消失、统计下降；再回行程页状态正确。
5. 切换方案 → 足迹保留（符合已确认规则），地图无重复点/无残留错误点。

### 5.3 Part 1 手工回归

1. 行程详情 Day 1 点「+ 添加地点」→ 填名称/类别/时间/备注 → 提交：时间线末尾立即出现、地图出现 marker、当日路线（若已展开）重新规划包含新点；刷新页面仍在。
2. 编辑一个手动地点（改名称）→ 坐标重新解析，时间线与地图同步；`Place` 与 JSON 双写一致。
3. 删除手动地点 → 时间线与地图移除，后续条目顺序正确，`sortOrder` 与下标仍对齐。
4. 当日已有 8 个块时添加：弹窗要求至少勾选移除 1 个；未勾选不能提交；提交后总数为 8，剩余条目顺序与时间保留。
5. 未配置高德 Key（或 geocode 失败）：添加仍成功，时间线可显示，地图降级文字地址，无报错。
6. AI 生成的时间块不出现编辑/删除按钮；手动地点才出现。
