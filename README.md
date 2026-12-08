<div align="center">

<img src="./public/brand/bovue-logo.png" alt="Bovue Logo" width="120" />

# Bovue · AI 旅行规划与足迹记录工具

**基于 Next.js 14 与大语言模型开发的全栈智能旅行助手**

[![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white)](https://capacitorjs.com/)

</div>

---

## 项目简介

做一份靠谱的旅行攻略，往往要翻几十篇笔记、比对大量信息；而旅行结束后，照片散在相册、心得散在备忘录，走过的城市也很难再串成一条完整的足迹。

**Bovue** 想解决的就是这两件事：出发前，用大语言模型把「目的地 + 天数 + 预算 + 偏好」直接变成可执行的行程；旅行后，用打卡、照片与地图，把这一趟真正走过的路沉淀成可回看的旅行足迹。

### 核心亮点

- 🤖 **AI 智能规划**：根据天数、预算与偏好，一次生成 3 套差异化方案（A 经典 / B 深度 / C 轻松），结构化校验，格式异常自动重试。
- 🧭 **行程内交通导航**：相邻节点之间可按步行 / 驾车 / 公交展开路线；公交方案给出「全程时长、分段耗时条、乘坐几站、开往方向」的高德式时间轴，结果按路段缓存，只有展开时才请求。
- 🗺️ **旅行线索墙**：地图缩放时照片实时重排成放射状拍立得，一城一锚点、红线一拖多；下钻省市时全国底图依然保留，悬停照片高亮对应连线。
- 🎫 **城市票根**：按城市聚合打卡生成票根，支持经典 / 云端 / 复古三种模板与八种主题色，可保存图片、分享，或生成「我的护照本」长图。
- 📸 **拾光回忆**：图文瀑布流与「拾光手记」便签两种卡片，多图带数量角标；原图存 IndexedDB，数据库只存 Key。
- 💰 **旅行记账**：行程内按分类记录支出，支持导出 / 导入备份文件。
- 📱 **多端适配**：Capacitor 工程已配置，Web 端可直接打包为 Android App；提供四季主题与浅色 / 深色外观。

---

## 界面演示

| 数据概览 | 行程详情与公交导航 |
| :---: | :---: |
| ![数据概览](./public/screenshots/overview.png) | ![行程详情与公交导航](./public/screenshots/detail.png) |
| **数据概览**：2×2 指标卡与胶囊筛选，一眼看清行程总数、完成进度与累计规划天数 | **行程详情与公交导航**：按需请求高德路径，公交方案展示全程、分段耗时、乘坐站数与开往方向 |
| ![旅行线索墙](./public/screenshots/board.png) | ![城市票根](./public/screenshots/tickets.png) |
| **旅行线索墙**：地图与拍立得结合，缩放实时重排、下钻保留全国底图，悬停照片高亮对应红线 | **城市票根**：三种模板与八种配色，左右滑动切换城市，可保存图片或生成护照长图 |
| ![拾光照片墙](./public/screenshots/gallery.png) | ![个人主页](./public/screenshots/profile.png) |
| **拾光照片墙**：图文瀑布流与「拾光手记」便签两种卡片，只收录用户主动写下的真实回忆 | **个人主页**：昵称签名、城市 / 照片 / 完成行程三项统计，以及四季主题与个性化装扮入口 |

---

## 技术架构

| 模块 | 技术选型 | 说明 |
| --- | --- | --- |
| 前端框架 | Next.js 14（App Router）+ React 18 + TypeScript | Server Component 直连数据库，交互部分拆分为 Client Component |
| UI 组件库 | Tailwind CSS + shadcn/ui + Lucide Icons | 统一设计语言，支持浅色 / 深色主题与移动端响应式 |
| 后端与数据库 | Next.js Route Handlers + NextAuth.js + Prisma 6 + SQLite | Credentials 登录（手机号 / 邮箱 + 密码），数组字段以 JSON 字符串存储 |
| AI 能力 | OpenAI 兼容 Chat Completions | 支持 OpenAI / DeepSeek / 硅基流动等服务；`json_schema → json_object → 纯 Prompt` 三级降级，未配置 Key 时使用内置 Mock |
| 地图服务 | 高德地图 JS API 2.0 + Web 服务 REST | 服务端统一经 `amapGet` 代理地理编码 / POI / 路径规划，前端负责渲染；未配置 Key 自动降级为文字地址 |
| 跨端方案 | Capacitor 8 | 通过 `server.url` 加载线上 Web 端，原生返回键已适配，可构建 Android APK / AAB |

### 数据与存储要点

- **照片原图**存 IndexedDB（localforage），数据库仅保存 `localDbKey`，避免把二进制塞进 SQLite。
- **行程与地点双写**：`Itinerary.days` 保存时间线 JSON，`Place` 保存结构化地点，保证时间线、地图与路线一致。
- **路线缓存**：`Place.transitDetails` 以「目标地点 + 出行方式」缓存路径详情，地点增删改后自动失效，减少高德配额消耗。
- **打卡足迹**：`CheckIn` 记录地点、经纬度、省市区与照片 Key 数组，只由用户主动打卡产生；完成行程仅更新状态，不会生成默认打卡。

---

## 本地运行指南 (Quick Start)

### 1. 克隆仓库并安装依赖

```bash
git clone <你的仓库地址>
cd ai-trip-planner
npm install
```

### 2. 配置环境变量

在项目根目录创建 `.env.local`（优先级高于 `.env`）：

```bash
# 数据库与鉴权（必填）
DATABASE_URL="file:./dev.db"
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="请替换为随机字符串"

# AI 能力（可选，留空则使用内置 Mock 数据）
OPENAI_API_KEY="sk-xxxxxxxx"
OPENAI_BASE_URL="https://api.siliconflow.cn/v1"
OPENAI_MODEL="deepseek-ai/DeepSeek-V3"

# 高德地图（可选，未配置时地图降级为文字地址 + 外部导航兜底）
AMAP_WEB_SERVICE_KEY="你的 Web 服务 Key"
AMAP_JS_KEY="你的 Web端(JS API) Key"
AMAP_SECURITY_CODE="你的 JS API 安全密钥"
```

> `AMAP_WEB_SERVICE_KEY` 用于服务端地理编码与路径规划，`AMAP_JS_KEY` 用于前端地图渲染，需在高德控制台分别创建对应平台的 Key。修改环境变量后需重启开发服务器。
>
> **面向 C 端用户时请优先使用服务端变量名**（`AMAP_JS_KEY` / `AMAP_SECURITY_CODE`，而非 `NEXT_PUBLIC_*`）：
> 客户端会在运行时向 `/api/amap/config` 拉取 Key，用户打开即有地图，无需任何配置；轮换 Key 时改服务端环境变量即可，不必重新打包 App。
> `NEXT_PUBLIC_*` 会被编译进前端产物，仅适合本地调试。

### 3. 初始化数据库并启动

```bash
npx prisma db push      # 同步数据模型到 SQLite
npm run db:seed         # 可选：写入演示账号与示例行程
npm run dev             # 访问 http://localhost:3000
```

演示账号：`13800138000` 或 `demo@trip.com`，密码 `123456`。

### 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 生产构建 |
| `npm run lint` | ESLint 检查 |
| `npm run db:seed` | 重置并写入演示数据 |
| `npm run db:studio` | 打开 Prisma Studio 查看数据 |
| `npm run cap:sync` | 同步 Web 资源到 Android 工程 |

---

## 降级策略

项目在缺少外部服务时仍可完整体验核心流程：

- 未配置 `OPENAI_API_KEY`：使用内置 Mock 方案生成行程，界面提示当前为 Mock 数据。
- 未配置高德 Key：地图与定位降级为文字地址清单，路线规划不可用但不阻断打卡与足迹记录。地点操作里的「用地图 App 导航」（高德 / 百度 / 腾讯）不依赖任何 Key，可直接唤起手机上的导航 App 或对应网页版；内置地图面板同样提供逐条「去导航」入口。
- 照片 EXIF 无经纬度：照片仍可保存与展示，但不会生成地图点位。

---

<div align="center">

**感谢每一位点开这个项目的人。**


</div>
