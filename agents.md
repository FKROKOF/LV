# AGENTS.md

供 AI 编码助手阅读的项目说明与开发流程。修改代码前请先读完本文件，优先遵循这里已有的约定，不要重复造轮子。

## 1. 项目概况

Bovue 是一个 AI 旅行规划 Web 应用：输入目的地 / 天数 / 预算 / 偏好，调用大模型生成 3 套差异化行程（A 经典 / B 深度 / C 轻松），选中后查看逐日时间线、地图定位与当日路线；另有打卡足迹、照片导入、通知中心、个人偏好等模块。

技术栈：

- Next.js 14 App Router + React 18 + TypeScript（`@/*` 指向 `src/*`）
- Tailwind CSS + shadcn/ui（`src/components/ui`，组件由 CLI 生成，不要手改其内部实现）
- Prisma 6 + SQLite（`prisma/dev.db`）
- NextAuth v4 Credentials（手机号 / 邮箱 + 密码，bcryptjs）
- OpenAI 兼容 Chat Completions（原生 `fetch`，未使用 openai SDK）
- 高德地图：服务端 REST 代理 + 前端 JS API 2.0
- Capacitor 8 Android 壳（`android/`、`capacitor/www`）
- 照片原图存 IndexedDB（localforage），数据库只存 Key

## 2. 常用命令

```bash
npm install                 # 安装依赖
npx prisma migrate dev      # 应用迁移并重新生成 Prisma Client
npm run db:seed             # 写入演示账号与示例数据（会重置演示账号行程）
npm run dev                 # 开发服务器 http://localhost:3000
npm run build && npm start  # 生产构建与启动
npm run lint                # ESLint
npm run db:studio           # Prisma Studio 查看数据
npm run cap:sync            # 同步 Web 资源到 Android 工程
npm run cap:open:android    # 用 Android Studio 打开
```

演示账号：`13800138000` 或 `demo@trip.com`，密码 `123456`。

## 3. 环境变量

两个文件都会被 Next.js 加载，**`.env.local` 优先级高于 `.env`**；两个文件都已被 `.gitignore` 忽略。修改后必须重启 `npm run dev` 才生效。

### `.env`（基础配置）

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | 是 | SQLite 连接串，默认 `file:./dev.db` |
| `NEXTAUTH_URL` | 是 | 本地 `http://localhost:3000` |
| `NEXTAUTH_SECRET` | 是 | 会话签名密钥，生产必须更换 |
| `AMAP_WEB_SERVICE_KEY` | 否 | 高德「Web服务」Key，服务端地理编码 / POI / 路径规划 |
| `NEXT_PUBLIC_AMAP_JS_KEY` | 否 | 高德「Web端(JS API)」Key，前端地图渲染 |
| `NEXT_PUBLIC_AMAP_SECURITY_CODE` | 否 | JS API 安全密钥，2021 年后新建 Key 必填 |

### `.env.local`（AI 模型，可选）

```bash
OPENAI_API_KEY=...
OPENAI_BASE_URL=https://api.siliconflow.cn/v1
OPENAI_MODEL=deepseek-ai/DeepSeek-V3
```

- 未配置 `OPENAI_API_KEY` 时自动降级为内置 Mock 数据，界面会提示。
- `OPENAI_BASE_URL` 留空默认 `https://api.openai.com/v1`。
- `OPENAI_MODEL` 必须与服务商模型名完全一致（如 `deepseek-ai/DeepSeek-V3`）。

### 打包 App 用

- `CAPACITOR_SERVER_URL`：App 壳加载的线上 Web 地址，例如 `https://app.example.com`。

## 4. 目录地图

```
prisma/
  schema.prisma         数据模型
  seed.ts               seed（tsx 执行）
src/app/
  (app)/                登录后页面（受 middleware 保护）
    dashboard/          行程列表
    trips/create/       创建行程表单
    trips/[id]/         行程详情（时间线 + 地图 + 完成行程）
    trips/[id]/variants/方案对比与选择
    trips/import/       照片导入
    footprints/         足迹（列表 / 时间线 / 详情）
    preferences/        个人偏好
    notifications/      通知中心
  actions.ts            Server Action：revalidateFootprintViews 统一失效足迹相关缓存
  api/                  REST 路由
    trips/[id]/complete/    一键完成行程并批量同步足迹
    trips/[id]/places/      手动地点新增；[placeId] 为编辑 / 删除
    trips/[id]/route/       当日路线规划
    trips/[id]/select/      方案选择
    footprints/             单条打卡（syncByPlace 按地点去重）与足迹详情
    photos/import/          EXIF 照片导入
    amap/                   poi / suggest 代理
  login/                登录页（public）
  map-demo/             JS API 单独验证页（public）
src/components/         layout / trip / footprints / map / dashboard / photos / preferences / ui
  trip/place-dialog.tsx 手动地点新增与编辑弹窗
  footprints/footprints-map.tsx 足迹地图，overlay 随 props 变化重绘
src/lib/
  ai/                   prompt、JSON Schema、解析校验、Mock、input 解析
  amap/                 server.ts（REST 代理）、http.ts（错误转 HTTP）、loader.ts（JS API）
  auth.ts prisma.ts     NextAuth 配置、Prisma 单例
  itinerary.ts          days JSON 解析、时间块排序与插入
  constants.ts          行程状态 / 预算等展示文案
  photo-*.ts            IndexedDB 存取、压缩与 EXIF 解析
src/middleware.ts       登录校验，matcher 见文件
```

## 5. 开发流程

### 5.1 首次启动

```bash
npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

### 5.2 修改数据模型（重要）

1. 编辑 `prisma/schema.prisma`。
2. 执行 `npx prisma migrate dev --name <迁移名>`。
3. **重启 dev server**。

> 已知坑：`prisma migrate dev` 会重新生成 Prisma Client，但已运行的 dev server 仍持有旧 Client，会报 `Unknown argument xxx`。必须重启，而不是反复改代码。

### 5.3 新增 API 路由

- 路径：`src/app/api/<domain>/<action>/route.ts`，导出 `POST` / `GET` 等。
- 需要登录的接口先取 session：

```ts
const session = await getServerSession(authOptions);
if (!session?.user?.id) {
  return NextResponse.json({ error: "请先登录" }, { status: 401 });
}
```

- 长耗时接口（如 AI 生成）加 `export const maxDuration = 300;`。
- 统一错误返回 `{ error: string }`；高德错误用 `src/lib/amap/http.ts` 的 `amapErrorResponse`。
- 前端用 `toast`（sonner）展示 `error` 字段。

### 5.4 新增页面

- 登录后页面放 `src/app/(app)/...`，会自动套用侧边栏 / 底部导航与鉴权。
- 默认写 Server Component，直接 `prisma` 查询；需要交互时拆出 `"use client"` 子组件。
- 页面跳转与刷新使用 `next/navigation` 的 `router.push` / `router.refresh`。

### 5.5 AI 生成链路（改 Prompt 必看）

请求流向：

```
create-trip-form.tsx
  → POST /api/trips/generate
  → lib/ai/input.ts       解析并裁剪入参（customRequirements ≤ 200 字）
  → lib/ai/prompt.ts      buildSystemPrompt / buildUserPrompt
  → lib/ai/generate.ts    调模型（三级降级 + 格式重试）
  → lib/ai/schema.ts      解析 JSON 并逐层校验
  → 写入 Trip + Itinerary + Place
```

关键约束：

- `response_format` 降级顺序：`json_schema` → `json_object` → 不传（硅基流动 DeepSeek-V3 不支持 JSON mode，靠 Prompt 里的字段契约约束）。
- `max_tokens = 8192`，请求超时 300s。3 套 × 3 天约 3500~4500 tokens；**调低上限会把 JSON 截断**。
- `finish_reason === "length"` 会直接按 `upstream` 错误快速失败，不做无意义重试。
- 解析校验会检查：3 个方案、天数一致、每天 ≥ 3 个时间块、每天必须有餐饮。改字段结构时同步改 `schema.ts` 与 `prompt.ts`。
- `placeCategory` 允许值：`attraction | food | transport | hotel`。
- 未配置 Key 时返回 Mock，`source: "mock"`。

### 5.6 高德接入

- 服务端统一走 `src/lib/amap/server.ts` 的 `amapGet`，不要在各路由里直接 `fetch` 高德。
- `geocodePlace(name, city)` 先调地理编码，失败（含 `30001`）再降级到 `/v5/place/text` POI 搜索。**不要去掉这个降级**：餐厅 / 酒店名走地理编码会稳定返回 `30001 ENGINE_RESPONSE_DATA_ERROR`。
- `10021`（QPS 超限）会自动等 600ms 重试一次；批量场景请串行 + 间隔 ≥ 250ms。
- 未配置 Key 抛 `AmapNotConfiguredError`，接口返回 503，前端降级为文字地址。
- 前端地图通过 `lib/amap/loader.ts` 动态加载 JS API。

### 5.7 打卡与照片

- `CheckIn` 记录地点、经纬度、省市区与照片 Key 数组。
- 原图经压缩后存 IndexedDB（`lib/photo-store.ts`），数据库只存 `localDbKey`；渲染用 `CheckinPhoto` / `usePhotoSrc`。
- 行程详情页打卡与足迹页双向同步：`POST /api/footprints` 的 `syncByPlace` 按 `tripId + placeName + userId` 查找或新建。
- 编辑足迹时若地点名未变，跳过高德 geocode，沿用原坐标。
- 打卡 / 删除 / 完成等数据变更后，必须调用 `src/app/actions.ts` 的 `revalidateFootprintViews()`，否则 `/footprints` 可能命中旧 Router Cache。

### 5.8 完成行程

入口：行程详情页底部「完成行程」按钮 → `POST /api/trips/[id]/complete`。

- 只更新 `Trip.status = "completed"`、`isVisited = true`，已完成行程重复请求幂等返回。
- **禁止**在完成行程或 AI 生成行程时批量写入 `CheckIn`：`CheckIn` 只能由用户主动「添加打卡 / 添加照片」产生，否则 AI 地名与攻略备注会被误当成用户回忆混入拾光。

### 5.9 手动增删地点

入口：行程详情页每日标题栏「添加地点」、每个地点后的「编辑 / 删除」。

- `POST /api/trips/[id]/places` 新增，`PATCH/DELETE /api/trips/[id]/places/[placeId]` 编辑与删除。
- **必须双写**：同时更新 `Itinerary.days` JSON 与 `Place` 表，保证时间线、地图 marker、当日路线一致。
- `Place.sortOrder` 始终等于当日 `timeBlocks` 数组下标；新增按时间插入，删除后整日重新编号。
- 时间必填，勾选「时间未定」时以 `unsetTime` 追加到当天末尾；单日上限 8 个地点。
- 仅手动新增的时间块带 `manual: true` 可编辑；删除对 AI 与手动地点都开放，删除地点不删除历史 `CheckIn`。

## 6. 约定与已知限制

- **SQLite 不支持 `String[]` / Prisma `Json`**：数组一律 JSON 字符串存储，读取时手动 `JSON.parse`（`destinations`、`preferences`、`CheckIn.photos`、`Itinerary.days`）。
- `Trip.status = "generating"` 表示「方案已生成、待用户选择」，UI 显示「待选方案」，不是生成中。
- `Trip.status` 取值 `generating | selected | completed`；完成行程直接复用 `completed`，无需新增字段或迁移。
- 足迹页按 `geoKey(lat, lng)`（保留两位小数）聚合 `CheckIn` 与 `PhotoMeta`，坐标接近的不同地点会合并为一个地图点。
- 「适合人群」没有独立字段，约定写在方案 `summary` 末尾，以「适合：」拆分。
- 公交路线是步行段 + 公交段折线拼接，仅示意，非精确导航。
- 单日路线最多取前 8 个地点，避免超调用限制。
- UI 文案、注释、错误提示统一中文。
- 不要修改 `.env.local` 之外的密钥来源；不要把密钥硬编码进源码。
- 临时诊断脚本放 `scripts/`，任务完成后删除。
- 不要提交 `android/`、`capacitor/`、`dev.db`、`.env*`。

## 7. 提交前自检

```bash
npx tsc --noEmit
npm run lint
```

关键手工回归路径：

1. 登录 → 创建行程（含自定义要求）→ 生成 3 套方案 → 选择方案。
2. 行程详情：时间线、地图标记、当日路线（步行 / 驾车 / 公交）。
3. 行程页打卡 → 足迹页可见；足迹页新增照片 → 行程页显示已打卡。
4. 行程详情页「完成行程」→ 状态变为「已完成」，拾光不新增任何打卡；用户主动添加打卡后才出现足迹与照片墙卡片。
5. 行程详情页手动添加 / 编辑 / 删除地点 → 时间线、地图 marker 与当日路线同步更新。
6. 未配置 AI Key 时走 Mock；未配置高德 Key 时地图降级为文字。

## 8. 打包为 App（Capacitor）

现状：项目已接入 Capacitor，Android 工程在 `android/`，App 壳通过 `server.url` 加载线上 Web 端，不静态导出（应用依赖 NextAuth、API 路由与 Prisma）。

```bash
# 1. 先将 Web 端部署到公网 HTTPS
# 2. 配置加载地址
set CAPACITOR_SERVER_URL=https://your-domain.com   # PowerShell: $env:CAPACITOR_SERVER_URL="..."
# 3. 同步并打开 Android 工程
npm run cap:sync
npm run cap:open:android
# 4. 在 Android Studio 中 Build APK / AAB
```

注意：

- 首次尚未生成原生工程时先执行 `npm run cap:add:android`（当前仓库已有 `android/`）。
- 不设置 `CAPACITOR_SERVER_URL` 时，App 只显示 `capacitor/www/index.html` 的提示页。
- 原生返回键由 `src/components/app/native-bridge.tsx` 处理。
- 若将来要做完全离线的静态包，需要拆分后端（API / 鉴权 / 数据库）并把 Next 改为 `output: "export"`，同时处理动态路由与 middleware 限制，成本较高。
