# Bovue · AI 旅行规划工具

![Bovue](public/brand/bovue-logo.png)

输入目的地、天数、预算与偏好，AI 生成 3 套差异化行程方案；选中方案后可查看逐日时间线，并在地图上定位地点、规划当日路线。

## 功能

- 账号登录（手机号或邮箱 + 密码，NextAuth Credentials）
- 行程列表：状态筛选、删除二次确认、头像风格个性化
- AI 生成 3 套方案（A 经典 / B 深度 / C 轻松），JSON Schema 结构化输出，格式异常自动重试 1 次
- 方案对比与选择，选择结果持久化
- 行程详情：逐日时间线 + 高德地图联动，点击地点定位并展示信息窗
- 当日路线：步行 / 驾车 / 公交三种方式，绘制折线并汇总耗时与距离
- 通知中心：未读角标、单条/全部已读、点击跳转对应行程
- 响应式：移动端底部导航、地图可折叠
- 降级能力：未配置 AI Key 时使用 Mock 数据；未配置高德 Key 时地图降级为文字地址

## 技术栈

Next.js 14（App Router）+ TypeScript · Tailwind CSS + shadcn/ui · Prisma + SQLite · NextAuth.js · OpenAI 兼容 API · 高德地图 JS API 2.0 + Web 服务 REST

## 快速开始

```bash
npm install
npx prisma migrate dev      # 初始化数据库
npm run db:seed             # 写入演示账号与示例行程
npm run dev                 # http://localhost:3000
```

演示账号：`13800138000` 或 `demo@trip.com`，密码 `123456`。

### 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 生产构建 |
| `npm run lint` | ESLint 检查 |
| `npm run db:migrate` | 执行 Prisma 迁移 |
| `npm run db:seed` | 重置并写入演示数据（会清空演示账号的行程） |
| `npm run db:studio` | 打开 Prisma Studio |

## 环境变量

编辑根目录的 `.env`（可参照下表填写）：

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | 是 | SQLite 连接串，默认 `file:./dev.db` |
| `NEXTAUTH_URL` | 是 | 本地为 `http://localhost:3000` |
| `NEXTAUTH_SECRET` | 是 | 会话签名密钥，生产环境请更换 |
| `OPENAI_BASE_URL` | 否 | OpenAI 兼容服务地址，留空默认 `https://api.openai.com/v1` |
| `OPENAI_API_KEY` | 否 | 留空时自动使用 Mock 数据 |
| `OPENAI_MODEL` | 否 | 默认 `gpt-4o-mini` |
| `AMAP_WEB_SERVICE_KEY` | 否 | 高德 Web 服务 Key，服务端地理编码 / POI / 路径规划 |
| `NEXT_PUBLIC_AMAP_JS_KEY` | 否 | 高德 Web 端（JS API）Key，前端地图渲染 |
| `NEXT_PUBLIC_AMAP_SECURITY_CODE` | 否 | JS API 安全密钥（2021 年后新建 Key 必填） |

> 修改 `.env` 后需要重启 `npm run dev`。

### AI 配置说明

- 任意兼容 `POST /chat/completions` 的服务均可接入（OpenAI、DeepSeek、Moonshot 等）。
- 优先请求 `response_format: json_schema`；服务返回 400/422 时自动降级为 `json_object`。
- 模型输出结构不合规（天数不符、缺少餐饮、时间块不足等）时自动重试 1 次，仍失败则返回友好错误提示。
- 未配置 `OPENAI_API_KEY` 时使用内置 Mock 方案，界面会提示当前为 Mock 数据。

### 高德地图配置

应用不直连 MCP，服务端通过 REST 代理调用高德 Web 服务，前端使用 JS API 渲染。

1. 打开[高德开放平台控制台](https://console.amap.com/dev/key/app)，创建应用。
2. 添加 Key，服务平台选 **Web服务** → 填入 `AMAP_WEB_SERVICE_KEY`。
3. 再添加 Key，服务平台选 **Web端(JS API)** → 填入 `NEXT_PUBLIC_AMAP_JS_KEY`，并在该 Key 的设置中获取**安全密钥**填入 `NEXT_PUBLIC_AMAP_SECURITY_CODE`。
4. 重启 dev server，访问 `/map-demo` 可单独验证 JS API 是否可用（地图、标记、信息窗体、折线）；行程详情页同时会启用地图定位与路线规划。未配置时页面会降级为文字地址清单。

#### 高德 MCP（可选，供 AI 编码助手使用）

MCP Server 只在编辑器侧使用，不影响应用运行。在 `d:\homework\.trae\mcp.json` 中加入：

```json
{
  "mcpServers": {
    "amap-maps": {
      "command": "npx",
      "args": ["-y", "@amap/amap-maps-mcp-server"],
      "env": {
        "AMAP_MAPS_API_KEY": "你的高德 Web 服务 Key"
      }
    }
  }
}
```

保存后重启 Trae，即可在对话中调用 `maps_search_detail` / `maps_geo` / `maps_direction_walking` / `maps_direction_driving` / `maps_direction_transit_integrated`。以[高德 MCP 官方文档](https://lbs.amap.com/api/mcp-server/gettingstarted)为准。

## 目录结构

```
prisma/                 schema、迁移与种子数据
src/app/
  api/                  鉴权、行程生成/选择/删除、通知、高德代理
  dashboard/            行程列表（状态筛选）
  trips/new/            创建行程
  trips/[id]/variants/  三方案对比与选择
  trips/[id]/           行程详情（时间线 + 地图）
src/components/
  layout/               顶栏、底部导航、通知、头像
  trip/                 行程卡片、表单、筛选、时间线
  map/                  高德地图组件
src/lib/
  ai/                   Prompt、JSON Schema、解析校验、Mock
  amap/                 服务端 REST 代理与 JS API 加载
```

## 已知限制

- 数据库为 SQLite，`preferences` / `days` 以 JSON 字符串存储（SQLite 连接器不支持 Prisma `Json` 类型）。
- 行程状态 `generating` 表示“方案已生成、待用户选择”，UI 展示为「待选方案」。
- 「适合人群」未单独建字段，约定写入方案 summary，以「适合：」后缀拆分展示。
- 地图相关视觉（marker、信息窗、折线）需配置高德 Key 后验证；未配置时走文字地址降级。
- 公交路线由步行段与公交段折线拼接，仅用于示意，非精确导航。
- 地点按名称地理编码，同名 POI 可能匹配到非预期位置。
- 路径规划单日最多取前 8 个地点，避免超出高德接口调用限制。
