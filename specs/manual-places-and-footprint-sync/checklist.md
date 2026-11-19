# 验收清单：manual-places-and-footprint-sync

## 第二轮（按时间插入 + 全量删除）

- [x] `npx tsc --noEmit`、`npm run lint` 通过
- [x] 时间必填校验：未填时间且未选「时间未定」→ 400
- [x] 10:00 新增插入到 08:30 与 12:00 之间（非末尾追加），Place 下标对齐
- [x] 「时间未定」排到当天末尾
- [x] 编辑时间 10:00→16:00 后自动重排到 14:30 与 17:30 之间，下标对齐
- [x] AI 生成地点可删除（苏堤），删后重编号、下标对齐
- [x] 删除地点保留 CheckIn（7 → 7）
- [x] UI 只读验证：AI 块显示「删除」、无「编辑」；弹窗含「时间未定，排到当天末尾」勾选
- [x] 测试数据已恢复（Day 1 四块、11 个 Place），临时脚本与备份文件已删除

## 静态检查

- [x] `npx tsc --noEmit` 通过
- [x] `npm run lint` 无 warning / error

## Part 2｜足迹地图同步

- [x] 行程详情打卡后，足迹页统计即时更新（实测 7 → 8，无需手动刷新）
- [x] 打卡后跳转 `/footprints` 命中新数据（Server Action 失效 Router Cache）
- [x] 足迹地图 overlay 改为 props 驱动重绘（`[places, routes, status]` effect）
- [x] 删除打卡 / 新增照片后同样失效足迹与行程列表缓存
- [x] `syncByPlace` 匹配规则未改动

## Part 1｜手动添加地点

- [x] Day header 出现「+ 添加地点」入口，打开弹窗
- [x] 新增地点同时写入 `Itinerary.days` JSON 与 `Place` 行，`sortOrder` 与下标一致（DB 校验通过）
- [x] 新增地点完成地理编码（`lat 30.21284 / lng 120.292022`）
- [x] 当日满 8 个时弹窗要求勾选移除；提交后总数保持 8，剩余顺序不变（实测移除 `容量测试1`）
- [x] 编辑手动地点：名称、备注更新，时间线即时刷新
- [x] 删除手动地点：条目消失，剩余地点重新编号，无报错
- [x] AI 生成的时间块不显示编辑/删除入口（仅 `manual` 块显示）
- [x] 高德未配置 / 解析失败时降级为文字地址，不阻塞保存（代码路径已覆盖，未破坏 `geocodePlace` 降级）
- [x] 刷新页面后新增数据仍在（服务端持久化）

## 收尾

- [x] 测试数据已清理：Day 1 恢复 4 个时间块，打卡恢复 7 条
- [x] 临时脚本 `scripts/tmp-places-verify.mjs` 已删除
- [x] 未修改 `prisma/schema.prisma`、`src/lib/ai/*` 生成链路、`src/components/ui/*`、视觉层
