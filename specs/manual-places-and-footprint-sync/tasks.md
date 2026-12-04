# 任务拆分：manual-places-and-footprint-sync

> 顺序：Part 2 全部完成后自测，再进入 Part 1；每步完成立刻验证，不批量攒改动。

## Part 2｜足迹地图同步修复

- [x] T2-1 新增 `src/app/actions.ts`（`"use server"`）：`revalidateFootprintViews()` 失效 `/footprints`、`/footprints/timeline`、`/dashboard`。
- [x] T2-2 `src/components/footprints/check-in-dialog.tsx`：保存成功后 `await revalidateFootprintViews()` 再 `onSaved()`（覆盖新增/编辑）。
- [x] T2-3 `src/components/footprints/footprint-detail.tsx`：删除成功、照片 PATCH 成功后调用 `revalidateFootprintViews()`。
- [x] T2-4 `src/components/footprints/footprint-timeline.tsx`：删除成功后调用 `revalidateFootprintViews()`。
- [x] T2-5 重构 `src/components/footprints/footprints-map.tsx`：
  - 初始化 effect 只建图（`[retryToken]`），保存 `amapRef`；
  - 新增 `[places, routes, status]` overlay 同步 effect：清空 → 重绘 polyline/交通标签/marker → 存 `overlaysRef`；
  - 卸载清理，保持 `fitAll/resetView` 行为不变。
- [x] T2-6 Part 2 自测：tsc / lint 通过；行程打卡 → 足迹页统计 7→8 即时更新；测试数据已清理。

## Part 1｜行程内手动添加地点

- [x] T1-1 `src/lib/ai/schema.ts`：`TimeBlock` 增加可选 `manual?: boolean`（不动 JSON Schema 与解析校验）。
- [x] T1-2 新增 `src/app/api/trips/[id]/places/route.ts`（POST）：
  - 鉴权、参数校验、行程/方案/当天解析；
  - `removeIndexes` 校验与「最终 ≤8」容量校验（`code: "DAY_CAPACITY"`）；
  - `geocodePlace(name, destination)` 失败降级为空坐标；
  - 事务：追加 JSON 块（`manual: true`）+ 删/改/建 `Place` 并保持 `sortOrder === 下标`；
  - `revalidatePath` 行程详情与 `/dashboard`。
- [x] T1-3 新增 `src/app/api/trips/[id]/places/[placeId]/route.ts`（PATCH / DELETE）：
  - 仅 `manual` 块可改；
  - 改名清空并重解析坐标，未改名沿用坐标；
  - 删除后对同日 `Place.sortOrder` 重新编号；
  - `revalidatePath`。
- [x] T1-4 新增 `src/components/trip/place-dialog.tsx`：create/edit 表单（名称/类别/时间/备注）+ 满 8 时的移除勾选与提交拦截。
- [x] T1-5 `src/components/trip/trip-detail.tsx` 接入：
  - Day header 「+ 添加地点」入口；
  - 手动块「编辑 / 删除」（删除带确认 Dialog）；
  - `handlePlaceSaved`：`router.refresh()` + 当前展示同一天的路线静默重取。
- [x] T1-6 Part 1 自测（浏览器）：新增 `测试地点A`（满 8 触发移除 `容量测试1`）、编辑为 `测试地点B`、删除；时间线即时更新、坐标已解析、刷新持久；测试数据与临时脚本已清理。

## 收尾

- [x] T3-1 `npx tsc --noEmit`、`npm run lint` 全绿。
- [x] T3-2 清理临时脚本（`scripts/tmp-places-verify.mjs`）与测试数据（Day 1 恢复 4 块、7 条打卡）。
- [x] T3-3 输出改动文件清单与验证结果。

## 变更文件清单

| 类型 | 文件 |
| --- | --- |
| 新增 | `src/app/actions.ts` |
| 新增 | `src/app/api/trips/[id]/places/route.ts` |
| 新增 | `src/app/api/trips/[id]/places/[placeId]/route.ts` |
| 新增 | `src/components/trip/place-dialog.tsx` |
| 修改 | `src/lib/ai/schema.ts` |
| 修改 | `src/components/trip/trip-detail.tsx` |
| 修改 | `src/components/footprints/check-in-dialog.tsx` |
| 修改 | `src/components/footprints/footprints-map.tsx` |
| 修改 | `src/components/footprints/footprint-detail.tsx` |
| 修改 | `src/components/footprints/footprint-timeline.tsx` |
| 不修改 | `prisma/schema.prisma`、`src/lib/ai/*`（除 schema 类型）、`src/components/ui/*` |
