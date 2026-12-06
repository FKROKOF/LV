# 协作规范（CONTRIBUTING）

> 面向本项目所有成员，以及协助开发的 AI 助手。所有规则以本文件为准。
> 最后更新：2026-12-06

---

## 1. 仓库与远端

| Remote | 地址 | 用途 | 谁能推 |
|---|---|---|---|
| **gitee** | `https://gitee.com/yu-zhenzeYU/travel` | **团队主仓，唯一日常使用的远端** | 所有人 |
| **origin** | GitHub `FKROKOF/LV` | 仅发布通道，推一次即触发线上部署 | **只有组长**，其他人不要碰 |

组员本地如果有指向 `gitcode.com` 的旧 remote（参赛仓库遗留），**建议改名或删除**，防止误推：

```bash
git remote rename origin gitcode-legacy    # 改名，之后 git push origin 会直接报错
```

> 组员不需要发布权限，推 GitHub 这一步只由组长执行。

---

## 2. 第一次准备（每人只做一次）

```bash
git clone https://gitee.com/yu-zhenzeYU/travel.git
cd travel
npm install
```

### 配置 `.env`

复制 `.env.example` 为 `.env`，填入真实值（连接串向组长索取，**不要自己编造**）：

```
DATABASE_URL="postgresql://...-pooler...neon.tech/neondb?sslmode=require"
DATABASE_URL_UNPOOLED="postgresql://...neon.tech/neondb?sslmode=require"
NEXTAUTH_SECRET="openssl rand -base64 32 生成"
NEXTAUTH_URL="http://localhost:3000"
```

注意：

- `DATABASE_URL` 是带 `-pooler` 的连接池地址，运行时用
- `DATABASE_URL_UNPOOLED` 是不带 `-pooler` 的直连地址，迁移用
- 两条都必须是 `postgresql://` 开头。**项目已从 SQLite 迁移到 Neon Postgres，`file:./dev.db` 不再可用**
- `.env` / `.env.local` 已在 `.gitignore` 中，不会被提交

### 生成客户端并启动

```bash
npx prisma generate
npm run dev
```

打开 http://localhost:3000 ，演示账号：`13800138000` / `123456`。

---

## 3. 日常操作（记住这四步）

```bash
git pull                                   # 1. 开工先拉
git status                                 #    检查有没有不该提交的文件
git add -A                                 # 2. 暂存
git commit -m "feat: 具体改了什么"          # 3. 提交（-m 必须带，否则会卡在 vim 里）
git push                                   # 4. 收工就推
```

前提：`main` 分支的上游已指向 Gitee。确认方式：

```bash
git rev-parse --abbrev-ref 'main@{upstream}'    # 应输出 gitee/main
```

- 输出 `gitee/main` → 上面的简写可用
- 输出 `origin/main` → 先执行 `git branch --set-upstream-to=gitee/main main`
- **不确定时永远用完整写法，任何配置下都不会错：**

```bash
git pull --rebase gitee main
git push gitee main
```

> PowerShell 里 `main@{upstream}` 必须加引号，否则 `@{}` 会被当成哈希表语法。

**推送被拒绝（`rejected / fetch first`）** 说明对方刚推过：

```bash
git pull --rebase gitee main
git push gitee main
```

**小步提交，小步推送。** 做完一个小功能就推一次，不要攒到下班。

---

## 4. 提交信息规范

统一前缀，方便最后整理 changelog：

| 前缀 | 用途 |
|---|---|
| `feat:` | 新功能 |
| `fix:` | 修 bug |
| `refactor:` | 重构（不改变行为） |
| `docs:` | 文档 |
| `chore:` | 杂项（依赖、配置、gitignore） |

示例：`feat: 旅行线索墙地图增加地名标签`

---

## 5. 五条禁令

违反其中任何一条都可能造成数据丢失或线上事故。

| # | 禁止 | 后果 |
|---|---|---|
| 1 | `npx prisma migrate dev` | 多人同时执行会造成迁移历史 drift，Prisma 可能要求 reset，**数据库被清空** |
| 2 | `npx prisma db push` | 绕过迁移历史，数据库变了但没有迁移文件，上线缺表 |
| 3 | `npm run db:seed` | `deleteMany` + 重建，**清空整个数据库** |
| 4 | 修改 `prisma/schema.prisma` | 需要加表加字段，告诉组长，由他统一改并生成迁移 |
| 5 | `git push -f` / `git reset --hard` / 整文件 `git checkout --theirs` | 冲掉别人的提交或自己的改动 |

另外：**提交前先 `git status`**，若输出里出现以下任意一项，立即停止，不要提交：

- `.env` / `.env.local` / `.env.production` 开头的文件
- `.next` 或 `.next-*` 目录
- `prisma/dev.db`
- `node_modules`

---

## 6. 冲突处理

`git pull --rebase` 报冲突时：

```bash
# 1. 看清冲突文件
git status

# 2. 手工编辑冲突文件，保留双方意图（不要整段删一边）
#    冲突标记：<<<<<<< / ======= / >>>>>>>

# 3. 标记已解决并继续
git add 冲突的文件
git rebase --continue

# 4. 全部完成后推送
git push
```

要点：

- **冲突不要靠 AI 自动选「接受传入 / 保留当前」**，自动选择经常把功能代码整段删掉
- 真解决不了，把冲突块原文贴给组长，两边意图都保留
- 想放弃这次 rebase：`git rebase --abort`（会回到 rebase 前的状态，安全）

---

## 7. 数据库协作约定

- 团队**共用一个 Neon dev 分支**，所以彼此的测试数据互相可见
- 需要加表 / 加字段 → **告诉组长**，由他一个人执行 `prisma migrate dev` 并提交生成的迁移文件到 `prisma/migrations_pg/`
- 其他人拉到新迁移文件后，只需 `npx prisma generate`，**不要自己跑迁移**
- 迁移文件必须和代码一起提交（`prisma/migrations_pg/xxx/migration.sql`），漏了就上线缺表
- 想用独立数据库测试：在 Neon 控制台从 `dev` 分支创建自己的分支（免费、秒级），**不要从 `production` 拉**

---

## 8. 当前暂停改动的模块

以下代码已完成并验证，**暂时不要修改**，两个已知问题留待线下讨论后统一处理：

- `src/components/footprints/travel-memory-board.tsx`
  - 投影函数：`createProjection` / `mercLat` / `getMapPosition`
  - 地名标签逻辑

已知待修问题：

1. **地图只显示「有照片」的打卡** —— `nodes` 从 `photos` 派生，无照片的打卡连红点都不画，与后台「共 N 次打卡」自相矛盾
2. **数据为空时 fallback 到硬编码假数据** —— `source = places.length > 0 ? places : MOCK_PLACES`，会显示哈尔滨 / 杭州 / 重庆 / 广州 + 5 张假照片，容易误判为真实数据

如果手上正在改相关代码，先停下来同步进度，避免撞车。

---

## 9. 常见报错

| 报错 | 处理 |
|---|---|
| `P1001` / Can't reach database server | `.env` 连接串不对，检查是否含 `?sslmode=require`、首尾空格、有无引号问题 |
| `P1013` / URL must start with `postgresql://` | 连接串还是 SQLite 格式，换成 Neon 的 |
| `@prisma/client did not initialize` | 忘了 `npx prisma generate` |
| 页面白屏 / 样式错乱 | 删除 `.next` 目录后重新 `npm run dev` |
| `EADDRINUSE: 3000` | 已有 dev server 在跑，直接用，或 `npm run dev -- -p 3001` |
| 照片墙裂图 / 长时间空白 | 部分测试照片来自外部图床（picsum.photos），国内访问不稳，不是代码问题 |

---

## 10. 发布流程（仅组长执行）

**顺序不能反**：先迁移数据库，再推代码。反了就是「新代码 + 旧库」，新功能直接报错。

```bash
# 1. 对 Neon production 跑迁移（用 .env.production.bak 的连接串，确认主机不是 dev 分支）
npx prisma migrate deploy

# 2. 本地最后验一次
npm run build

# 3. 推 GitHub，触发线上自动部署
git push origin main
```

发布后线上验证四项：登录、足迹地图、群聊记账、找回密码。

回滚：线上平台控制台回滚到上一个正常部署；数据库不用回滚（迁移是纯增量的，旧代码不感知新表）。

---

## 11. 给 AI 助手的额外约定

使用 Trae / Cursor 等 AI 助手参与开发时，额外要求：

- 缺少必需信息（尤其数据库连接串）时**立即停下询问**，禁止编造、禁止用 SQLite 路径冒充、禁止搜索网上的连接串
- 禁止创建占位的 `.env` 后继续执行
- 执行 `git add` 前先跑 `git status`，发现敏感文件立即停止并报告
- 修改代码后主动跑 `npx tsc --noEmit` 和 `npm run lint`，报告实际输出而非肯定性描述
- 不得声称「已验证页面效果」而实际没有打开浏览器；无法验证时明确说明「仅代码层验证」
