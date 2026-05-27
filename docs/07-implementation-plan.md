---
name: implementation-plan
description: Nebula Cinema 实施计划总览。基于 03-spec.md §13 的 P1-P15 子计划展开，含批次依赖、横切关注、进度追踪、风险登记。
version: 1.0
last_updated: 2026-05-26
status: READY
---

# 🚀 Nebula Cinema · 实施计划总览

> 本文件是 [03-spec.md](03-spec.md) 的工程化拆解。每个子计划（P1-P15）可独立执行与验收。
> 实施过程中如有偏离，**必须**回写 spec 并经用户确认；不允许"凭记忆"改动决策。

---

## 0. 工作纪律（实施期不可漂移）

1. 任何 P 子计划开工前 → **重读 [PROJECT_ANCHOR.md](PROJECT_ANCHOR.md) + [03-spec.md](03-spec.md) 对应章节**
2. 每完成一项任务 → 更新本文件「§7 进度追踪表」对应行
3. 任何与 spec 不符的发现 → 暂停实施，回到 brainstorm 流程，更新 spec 后再继续
4. 任何新增依赖 / 替换技术栈 → 必须回写 spec §2.4「技术栈锁定」并标注理由
5. 每批次完成后做一次「冷启动重读」：当作新会话，只看锚点 + spec，验证下一批次理解无误

---

## 1. 批次依赖图

```
批次 1 ──────────► P1 基础设施 / monorepo
                          │
批次 2 ──────────► P2 数据层    P3 共享契约
                       │  │       │  │
                       └──┴───┬───┴──┘
                              ▼
批次 3 ──► P4 Auth/RBAC   P5 采集子系统   P6 前台基础页
              │              │                 │
批次 4 ──► P7 播放/解析   P8 实时弹幕   P9 后台 UI
              │              │              │
批次 5 ──► P10 会员/支付  P11 广告  P12 SEO  P13 社区  P14 用户中心
                          │ │ │ │ │
                          └─┴─┴─┴─┘
                              ▼
批次 6 ──────────► P15 监控 / 告警 / 灰度上线
```

每批次内部子任务可并行，批次间严格顺序。

---

## 2. P1-P15 子计划摘要

每个子计划在本节给「目标 / 输入 / 文件级任务清单 / 验收 / 风险」5 段式概要；
长任务（>1 周工作量）会另起独立文件 `plans/PXX-<slug>.md`。

### P1 · 基础设施与 monorepo（批次 1）

**目标**：搭起 turbo + pnpm monorepo 骨架，VPS Docker Compose 起最小依赖（pg/redis/meilisearch/caddy），Vercel 项目可一键预览部署。

**输入**：spec §2.3 仓库结构 / §2.4 技术栈

**任务**：
- `pnpm-workspace.yaml` + `turbo.json` + 根 `package.json`
- `apps/web` `apps/collector` `apps/realtime` `apps/scheduler` 4 个空骨架（仅 `package.json` + `src/index.ts`）
- `packages/{db,shared,adapters,auth,ui,config}` 6 个空包
- `packages/config/tsconfig` + `eslint` + `tailwind` 共享基线
- `infra/docker-compose.yml`：postgres:16 / redis:7 / meilisearch / caddy
- `infra/caddy/Caddyfile`：自动 HTTPS + 反代 Worker/Realtime
- `infra/cloudflare-worker/proxy.js`：占位 worker（仅返回 200）
- `.github/workflows/ci.yml`：lint + typecheck + build 三阶段
- `apps/web` 在 Vercel 预览部署（hello world）
- `README.md` 列出 dev 启动命令（含 docker compose up）

**验收**：
- `pnpm i && pnpm build` 在干净机器一次过
- `docker compose up -d` 起 4 个服务全部健康
- Vercel 预览站点 200
- CI 在 PR 上自动跑通

**风险**：
- pnpm + turbo 跨平台路径问题（Windows 用户）→ `.npmrc` 设 `shamefully-hoist=false`，统一 cwd

---

### P2 · 数据层（packages/db）（批次 2）

**目标**：完成 [04-data-model.md](04-data-model.md) 全部 schema 落地为 Prisma + Repository 抽象，支持 Postgres 主库连接 + PgBouncer 池化。

**输入**：spec §2.2 八大子系统对存储的依赖；本仓 02-brainstorm-workbook §2 的 8 大聚合域

**任务**：
- 写完整 [04-data-model.md](04-data-model.md)（spec §2.2 摘要 → 完整 schema 包括 Tag/Region/Category/Person/Credit/Still/Subscription/Order/Payment/Refund/Feed 等所有补全表）
- `packages/db/prisma/schema.prisma` 落地全部 model
- `pnpm db:migrate` 首次 migration
- `packages/db/src/repository/*.ts`：每个聚合域一个 Repository（VodRepo / CollectorRepo / UserRepo / SubscriptionRepo / CommentRepo / DanmakuRepo / AdRepo / SettingRepo）
- 每个 Repository 用接口 + 实现两层（接口在 packages/shared，实现在 packages/db）
- `packages/db/src/seed.ts`：种子数据（5 角色 + 10 权限 + 5 Plan + 几条 demo Vod）
- 单元测试：每个 Repository 的核心方法（用 testcontainers 起一次性 pg）

**验收**：
- `pnpm db:migrate dev` 可重复执行
- `pnpm db:seed` 后 admin@nebula 用户可登录后台
- Repository 单测 100% 通过
- Prisma Studio 能打开所有表无错误

**风险**：
- 复合唯一键 / 索引 在 PG 16 部分语法差异 → 用 `@@index` 显式声明
- cuid() 在 sharding 场景的可能冲突 → 暂可忽略，<1 亿条不会撞

---

### P3 · 共享契约（packages/shared）（批次 2）

**目标**：所有 API endpoint 用 Zod schema 双向校验，TS 类型自动派生供前后端共用。

**输入**：spec §9.1 路由清单 / §9.2 契约要求

**任务**：
- `packages/shared/src/contracts/`：每个 API 一个文件
  - `vod.ts`、`list.ts`、`search.ts`、`parse.ts`、`proxy.ts`、`progress.ts`、`me.ts`、`admin.ts`、`auth.ts`、`billing.ts`、`comment.ts`、`danmaku.ts`、`realtime.ts`
- 每个 contract 导出 `XxxRequest` `XxxResponse` Zod schema 与派生类型
- `packages/shared/src/constants/`：枚举常量、配置项 key、错误码
- `packages/shared/src/errors/`：统一错误类（AuthError / RateLimitError / NotFoundError / ParseFailedError 等）
- `packages/shared/src/utils/`：fingerprint、hmac、time、slug 等纯函数工具

**验收**：
- 在 web 与 collector 都能 `import { VodDetailResponse } from '@nebula/shared'` 通过类型校验
- 所有契约有 vitest 单测覆盖 happy path + invalid input

**风险**：低

---

### P4 · Auth / RBAC（批次 3）

**目标**：邮箱验证码登录跑通；RBAC 中间件可守卫 API；后台菜单按角色动态渲染。

**输入**：spec §4.2 RBAC / §7.1 Auth

**任务**：
- `packages/auth/`：NextAuth.js v5 配置 + 自建 Email/MagicCode Provider
- BFF API：`/api/auth/email/request` `/api/auth/email/verify` `/api/auth/signout` `/api/auth/me`
- 限频中间件（Upstash Ratelimit 兼容协议接 ioredis）
- Resend 邮件模板（太空主题，HTML + 文本回退）
- 服务端 helper：`requireUser(ctx)` `requirePermission(ctx, 'vod:edit')` `getCurrentUser(req)`
- 客户端 hook：`useUser()` `useEntitlement(feature)`
- e2e 测试（Playwright）：登录 → 跳转用户中心 → /admin 拒绝

**验收**：
- 真实邮箱可收到验证码
- 错误验证码 / 过期 / 频率超限 三类失败有明确错误返回
- super 角色访问 `/admin/*` 通过；user 角色被 403
- 退出后 cookie 清空，刷新页面回到游客态

**风险**：
- Resend 在某些区域延迟高 → 邮件模板尽量简化，或备 SES Provider

---

### P5 · 采集子系统（批次 3）

**目标**：V10 JSON Adapter 跑通真实资源站，BullMQ 三队列 + 调度器 cron 全链路通；后台采集面板 UI 可触发任务、看实时日志。

**输入**：spec §5 全节；新写 [05-collector-integration.md](05-collector-integration.md)

**任务**：
- `packages/adapters/source/types.ts` SourceAdapter 接口
- `packages/adapters/source/v10-json.ts` 实现（含 vod_play_url 解析、playFrom 多线路、stripHtml）
- `apps/collector/src/queues/`：collect / merge / thumbnail 三个 BullMQ 消费者
- `apps/collector/src/jobs/full.ts` `incremental.ts` `merge.ts` `thumb.ts`
- `apps/scheduler/src/jobs.ts`：6 条 cron（spec §5.3）
- 指纹算法 `packages/shared/src/utils/fingerprint.ts` + 单测（含中英文混合、繁简、空白边界）
- 后台 UI：`/admin/collect` 列表 + 任务队列 + SSE 实时日志
- 至少接入 3 个真实 V10 JSON 资源站作为 demo Collector
- 健康检查 cron + 失败 Webhook（Discord/Telegram 选一）

**验收**：
- 后台一键全采，能在 < 30 分钟内入库 ≥ 5 万条
- 多源同片自动归并到同一 vod_id（验证片单：选 3 个同片、不同源采集后查 Vod 表）
- 增量 1h 任务每整点跑，CollectLog 可查
- 故意杀 collector-worker 进程 → 重启后断点续采
- 单源连续 3 次失败 → 状态变冷却 + 告警送达

**风险**：
- 部分资源站接口字段格式不规范 → JsonV10Adapter 内做容错（Number/String 转换、空字段默认）
- 真实站接口偶发 50x → 失败重试 + 限速（spec §5.6）

---

### P6 · 前台基础页面（批次 3）

**目标**：首页 / 列表 / 详情 三个页面跑通，沿用 [01-frontend-design.md](01-frontend-design.md) 设计稿，太空主题视觉到位。

**输入**：spec §3 / 01-frontend-design.md 全文

**任务**：
- `apps/web/src/app/layout.tsx`：SpaceBackground + AuroraNav + CommandPalette + Footer
- `packages/ui/`：spec §1.5 + 设计稿§五 列出的所有共享组件（GlassCard/GlowButton/MovieCard 等）
- 路由实现：
  - `/` 首页 RSC + 横向轨道（Top10 / Bento / 推荐 / 最新 / 高分）
  - `/list/[type]` 分类筛选 + 虚拟滚动
  - `/vod/[slug]` 详情 ISR + JSON-LD
- BFF 读路径：`/api/v1/list` `/api/v1/vod/[slug]` `/api/v1/vod/[slug]/sources` `/api/v1/vod/[slug]/episodes`
- Tailwind 主题 token 落到 `tailwind.config.ts`（spec §3.1 颜色/字体/动画）
- `prefers-reduced-motion` 全局兜底
- Lighthouse 在首页跑分 SEO/性能 ≥ 90

**验收**：
- 4 断点（375/768/1024/1440）视觉一致
- 设计稿§七自检清单全部 ✓
- 卡片 hover 视频预览生效（桌面）+ 长按生效（移动）
- 详情页 JSON-LD 通过 Google Rich Results Test

**风险**：
- 首屏 bundle 超 220KB → 拆分 framer-motion 按需 import + Artplayer 在播放页才加载

---

### P7 · 播放与解析子系统（批次 4）

**目标**：播放页可播 m3u8 / mp4 / iframe 三类源；解析池命中失败自动降级；CF Worker 防盗链可一键开关。

**输入**：spec §6；新写 [06-player-integration.md](06-player-integration.md)

**任务**：
- 写完整 06-player-integration.md
- `packages/adapters/player/types.ts` 接口 + `artplayer.ts` 实现
- `apps/web/src/components/player/NebulaPlayer.tsx`
- 自研插件：ads / cinema / source-switcher
- `packages/adapters/parser/pool.ts`：ParserPool 实现 + Redis 健康度记录
- BFF：`/api/v1/parse` `/api/v1/proxy/sign`
- `infra/cloudflare-worker/proxy.js`：完整版（HMAC 验签 + m3u8 改写 + ts 透传）
- 部署 Worker 到 `proxy.<domain>`，配 wrangler.toml
- 播放页 `/play/[slug]/[ep]/[srcId]`：URL shallow routing
- WatchHistory 节流 PUT
- 试看模式（非 VIP 5 分钟封顶）

**验收**：
- 3 类源各播 1 部成功
- 故意挂掉一个解析接口 → 自动降级到下一个
- Worker 关闭 → 严格防盗链源失败回原始链接（带前端 referer/ua 兜底）
- HMAC token 6h 过期后自动重签
- 切线路 / 切集 不重载页面，进度连续

**风险**：
- 不同源的 m3u8 多种"伪 m3u8"格式 → ParserPool.extractM3U8 多 fallback 路径
- CF Worker 免费档每天 100k 请求 → 仅严格防盗链源启用，预估每日 ~10k

---

### P8 · 实时弹幕服务（批次 4）

**目标**：弹幕 WS 在两浏览器实时互通，敏感词进 PENDING 不出现，水平扩展时多 realtime 实例 fanout 正常。

**输入**：spec §8.4

**任务**：
- `apps/realtime/src/server.ts`：Fastify + ws + ioredis
- 协议实现（send / ping / kicked / online）
- DanmakuFilter aho-corasick 敏感词加载 + 内存匹配
- 5 秒批量 INSERT 缓冲
- 客户端：Artplayer 弹幕插件接入 WS
- BFF：`POST /api/v1/realtime/token` 签发 5min JWT；`GET /api/v1/vod/[slug]/danmakus` 拉历史
- 限频：单连接 1 条/秒，单 IP 5 条/秒
- 同账号同集多设备：踢出最早连接

**验收**：
- 两窗口发送弹幕实时互见
- 含敏感词的弹幕本人能看（PENDING 状态），他人不可见
- 起两个 realtime 容器，加 nginx 负载均衡，互通正常
- WS 断线后 5s 内自动重连

**风险**：
- ws 在 Vercel 不可用 → 必须部署在 VPS（已在 spec 锁定）
- aho-corasick 敏感词 > 1w 条加载慢 → 进程启动时一次性加载，热更新经 Redis Pub

---

### P9 · 后台管理（批次 4）

**目标**：8 模块 UI 全部可用；RBAC 守卫；所有写操作有 AuditLog。

**输入**：spec §4 / §11 风险表

**任务**：
- `apps/web/src/app/admin/layout.tsx`：玻璃风后台壳 + 角色菜单
- 8 个模块 UI（spec §4.1 表格）
- 每模块对应 BFF：`/api/v1/admin/{vod,collect,user,billing,ads,community,system}`
- TanStack Table + 虚拟滚动用于大数据列表
- react-hook-form + zod resolver 复用 packages/shared contract
- 危险操作二次确认（输入名称匹配）
- AuditLog 中间件：所有 admin POST/PUT/DELETE 自动记录
- 角色管理 UI：编辑权限矩阵
- 友链 / 敏感词 / SEO 全局设置 / 审计日志四个系统设置子页

**验收**：
- 5 角色权限严格隔离（用 5 个测试账号验证）
- 影视模块批量编辑 100 条 < 5s
- 审计日志可按 actor/action/时间筛选导出

**风险**：
- 后台 bundle 体积大 → admin 路由独立分包；非首屏组件 dynamic import

---

### P10 · 会员与支付（批次 5）

**目标**：5 等级会员配置可改；Stripe / PayPal / 卡密三通道 checkout 通过；订阅状态准确同步。

**输入**：spec §7

**任务**：
- `packages/adapters/payment/types.ts` 接口
- StripeAdapter（Checkout Session + Subscription + Webhook）
- PayPalAdapter（Orders v2 + Subscriptions + IPN）
- RedeemCodeAdapter（卡密兑换）
- BFF：`/api/billing/checkout` `/api/billing/redeem` `/api/billing/webhook/{stripe,paypal}`
- `prisma.$transaction` 入账 Order → Payment → Subscription
- 幂等键：用 Stripe event.id / PayPal txn id 做唯一索引防重放
- 后台卡密生成器：批量 + 导出 CSV
- 用户中心订阅页：当前 Plan / 续费按钮 / 取消订阅
- 退款流程（仅 super 角色可触发）

**验收**：
- 测试模式（Stripe/PayPal sandbox）下三通道 checkout → 订阅激活
- 同一 webhook event 重发 → 不重复入账
- 卡密用过即失效，复用报错
- 订阅到期自动降级 FREE（cron 每日检查）

**风险**：
- Webhook 域名验签复杂 → 用各 SDK 的官方验签库，禁止手写
- 退款边缘情况（部分退款 / 已用大半时长）→ MVP 仅支持全额退款，部分退款挂 backlog

---

### P11 · 广告子系统（批次 5）

**目标**：6 位广告位渲染；曝光统计；VIP 免广告生效。

**输入**：spec §8.1

**任务**：
- 后台 `/admin/ads`：位 + 素材 + 投放时段 + 权重
- `<AdRenderer slot="..." />` 客户端组件 + `useEntitlement('ad.free')` 判定
- IntersectionObserver 上报 `/api/ads/impression?cid=...`
- 自研 Artplayer 插件：preroll（5s 跳过）/ pause / corner
- AdSense 嵌入位（脚本注入沙箱）
- 后台广告统计页（曝光 / 点击 / CTR）

**验收**：
- VIP 账号在 6 个位都不展示广告
- preroll 5 秒后"跳过"按钮可点
- 暂停广告关闭后恢复播放
- AdSense 脚本不触发 CSP 错误

**风险**：
- Artplayer 插件接入 ads 与官方插件冲突 → 用 namespace 隔离

---

### P12 · SEO + Sitemap + JSON-LD（批次 5）

**目标**：Lighthouse SEO ≥ 90；Google Rich Results 通过；sitemap 可被 Google Search Console 抓取。

**输入**：spec §8.2

**任务**：
- `app/sitemap.xml/route.ts`：索引文件
- `app/sitemap-vod-[N].xml/route.ts`：分片，每片 5 万 URL，由调度器每天凌晨写到 R2
- `app/robots.txt/route.ts`
- `generateMetadata` 在所有页面：title / description / OG / Twitter
- 详情页 JSON-LD：根据 `Vod.type` 选 Movie / TVSeries schema
- SeoOverride 后台 UI（已在 P9 顺便做）
- Google Search Console 验证 + 提交 sitemap

**验收**：
- Lighthouse SEO 得分 ≥ 90
- Rich Results Test 详情页通过 Movie schema 验证
- sitemap.xml 在浏览器打开能看到分片索引

**风险**：低

---

### P13 · 社区（批次 5）

**目标**：评论楼中楼 + 公开片单 + 关注信息流可用；后台审核流程通畅。

**输入**：spec §8.3

**任务**：
- 详情页 `<CommentTree>` 组件 + cursor 分页
- 评论 BFF：增删改查 + 点赞 + 举报
- 后台审核 UI（评论 / 弹幕 / 举报合一）
- 用户中心「我的片单」CRUD
- 片单详情页 `/playlist/[id]` ISR
- Follow 表 + 写时扩散到粉丝 Redis stream
- 信息流 UI（用户中心首屏）
- 敏感词过滤同 P8（共用 DanmakuFilter）

**验收**：
- 楼中楼 2 层正常展示，超过 2 层"展开更多"
- 片单可被收藏 / 关注 / 取消关注
- 关注后发布片单 → 粉丝信息流 < 2s 出现

**风险**：
- 写时扩散在大粉丝量爆款用户处可能拖慢 → 中型规模够用，超 1w 粉时改读时聚合

---

### P14 · 用户中心（批次 5）

**目标**：观影宇宙仪表盘 + 历史 + 收藏 + 想看 + 设置 全部可用。

**输入**：spec §3.4「用户中心」部分

**任务**：
- `/user` 玻璃侧边栏 + 多 Tab
- `<WatchHeatmap>`（visx 月度热力图）
- `<GenreRadar>`（雷达图）
- `<ContinueWatching>`
- `<AchievementBadge>`
- BFF：`/api/v1/me/*` 全部端点

**验收**：
- 看片 → 历史立刻出现
- 收藏 → 收藏列表立刻出现
- 仪表盘数据 < 1s 加载

**风险**：低

---

### P15 · 监控 / 告警 / 灰度上线（批次 6）

**目标**：上线前可观测性补齐；灰度切流安全。

**输入**：spec §10 / §1.4 成功标准

**任务**：
- Sentry 接 web / collector / realtime 三处
- collector / realtime 暴露 `/metrics`（prom-client）
- Grafana Cloud 免费档接 prometheus
- Discord/Telegram Webhook 告警（采集失败 N 次 / 解析池可用率 < 70% / 5xx 比例突增）
- 上线灰度策略：
  1. 先开 5% 流量（CF Workers route 配 weighted）
  2. 监控 24h 无 P0 → 50%
  3. 再 24h → 100%
- 回滚预案文档（rollback runbook）
- pg_dump 每日 → R2，保留 30 天

**验收**：
- Sentry 故意抛错可见
- /metrics 端点返回 prom 格式
- 触发一次假告警 → Discord 收到
- 灰度 5% 验证 24h 无错

**风险**：
- Sentry 免费配额超限 → 设 sample rate 0.1 + ignoreList 静态资源 404

---

## 3. 横切关注（Cross-cutting）

以下要求适用于**所有** P 子计划，不在某一项里单独列：

### 3.1 测试基线
- 每个 package 至少有 vitest 单测覆盖核心逻辑
- 关键流程（登录 / 播放 / 支付 / 采集）必须有 Playwright e2e
- e2e 跑在 CI 的 PR 上，跑挂阻塞合并

### 3.2 类型与契约
- 全仓 strict TS（noUncheckedIndexedAccess + exactOptionalPropertyTypes）
- API 调用方必须用 packages/shared 的 contract，禁止裸 fetch + 手写类型
- DB 查询必须经 Repository，禁止业务代码直接 `prisma.xxx`

### 3.3 安全基线
- 所有用户输入 Zod 校验
- 所有写操作鉴权 + 审计
- 密钥经环境变量注入，禁止硬编码（含 dev fixture）
- 第三方脚本（AdSense / 解析接口）注入有 CSP 白名单
- HMAC token / JWT 私钥仅在服务端持有
- 防 SQL 注入：Prisma 参数化（默认）；防 XSS：评论/弹幕渲染统一经 sanitize-html

### 3.4 可观测性
- 所有错误经 Sentry
- 所有外部调用（采集源、解析池、Stripe、PayPal、Resend）记 traceId
- 关键业务事件（注册 / 订阅 / 退款 / 采集 / 弹幕发送）必有 audit / metric

### 3.5 性能基线
- 首屏 bundle < 220KB gzip
- API p95 < 200ms（DB 查询 < 50ms，Redis 缓存命中率 > 80%）
- 图片走 next/image 或 R2 + Cloudflare Polish

### 3.6 可访问性
- 设计稿§七自检清单逐项验收
- 所有交互组件有 focus ring + aria-label
- 颜色对比度 ≥ 4.5:1（详情页正文 ≥ 7:1）

### 3.7 国际化预留
- 文案统一进 `apps/web/src/i18n/zh.ts` 等结构（虽然 MVP 仅中文）
- 时间显示走 `Intl.DateTimeFormat`，不硬编码 "yyyy-MM-dd"
- 货币显示走 `Intl.NumberFormat`，便于多通道支付

---

## 4. 工期估算（粗略，单人约束）

| 批次 | 内容 | 工时（周） |
|------|------|-----------|
| 1 | P1 | 0.5 |
| 2 | P2 + P3 | 1.5 |
| 3 | P4 + P5 + P6 三路并行 | 4 |
| 4 | P7 + P8 + P9 三路并行 | 4 |
| 5 | P10 + P11 + P12 + P13 + P14 五路并行 | 5 |
| 6 | P15 + 灰度 + 联调 | 1 |
| **合计** | | **16 周** |

> 多人开发可压缩到 8-10 周。
> "三路并行"假设有人或并发能力，单人需要按子计划串行，工时×2~3。

---

## 5. 决策快查（实施期不再回头讨论）

| # | 决策 | 来源 |
|---|------|------|
| D1-D10 | 见 spec §11 | brainstorm 已锁定 |

任何想偏离的冲动，先回查 spec §11，再回查 [PROJECT_ANCHOR.md §5 防漂移规则](PROJECT_ANCHOR.md#5-防漂移规则anti-drift-rules)。

---

## 6. 风险登记（持续更新）

| ID | 风险 | 触发条件 | 缓解 | 状态 |
|----|------|---------|------|------|
| R-01 | 采集源批量失效 | > 50% Collector 同日 successRate < 0.3 | 多源 + 健康检查 + 告警 | 监控中 |
| R-02 | CF Worker 流量超免费档 | 月请求 > 1000 万 | 仅严格防盗链源启用 + 限频 | 监控中 |
| R-03 | DMCA 投诉 | 任意收到 takedown | 立即下架 + 备域名 + 联系律师 | 待发生 |
| R-04 | Vercel ↔ VPS 网络抖动 | DB 查询 p95 > 500ms 持续 5 分钟 | PgBouncer + Redis 聚合缓存 | 监控中 |
| R-05 | Stripe / PayPal 拦截 | 商家账号被风控 | 提前准备多个支付账号 + 卡密兜底 | 待发生 |

---

## 7. 进度追踪表（**每完成一项实时更新**）

| Plan | 任务 | 状态 | 负责 | 完成日期 | 备注 |
|------|------|------|------|---------|------|
| P1 | monorepo 骨架 | ✅ | claude | 2026-05-27 | pnpm 9.12.3 + turbo 2.9.14 + Node 20.11+ |
| P1 | docker compose 起本地依赖 | ✅ | claude | 2026-05-27 | postgres 16 + redis 7 + meilisearch v1.10 + caddy(prod profile) |
| P1 | Vercel 预览部署 | ✅ | wf00131 | 2026-05-27 | https://dywzhan.vercel.app · Status Ready · Error Rate 0% · Edge cached on push to main |
| P1 | CI workflow | ✅ | claude | 2026-05-27 | lint + typecheck + build + format-check |
| P1 | 共享 config 包 | ✅ | claude | 2026-05-27 | tsconfig × 4 + eslint × 3 + tailwind preset |
| P1 | apps × 4 骨架 | ✅ | claude | 2026-05-27 | web (Next.js 14) + collector + realtime + scheduler |
| P1 | packages × 6 骨架 | ✅ | claude | 2026-05-27 | db / shared / adapters / auth / ui / config |
| P1 | CF Worker 占位 | ✅ | claude | 2026-05-27 | wrangler.toml + placeholder index.js |
| P1 | web hello world | ✅ | claude | 2026-05-27 | 太空主题 token + GlassCard 跨包链路验证 |
| P1 | 验收：pnpm install / typecheck / build | ✅ | claude | 2026-05-27 | 10/10 包通过；web 路由 / 138B + 87.4kB First Load |
| P2 | 04-data-model.md 完整版 | ✅ | claude | 2026-05-27 | 1808 行 / 16 章节，自审修复 Report 软外键，用户审阅通过 |
| P2 | Prisma schema 落地 | ✅ | claude | 2026-05-27 | 30 model + 14 enum + 5 多对多隐式表，validate 通过 |
| P2 | Repository 层 | ✅ | claude | 2026-05-27 | 5 个核心 Repository（Vod/User/Collector/Plan/Setting），接口 in shared，实现 in db |
| P2 | seed 脚本 | ✅ | claude | 2026-05-27 | 幂等：27 perm + 5 role + 48 role-perm + 5 plan + 12 cat + 12 region + 6 ad-slot + 15 setting + 20 tag + 10 filter + admin user + 5 demo vods |
| P3 | shared/contracts | ✅ | claude | 2026-05-27 | api/* 10 个 Zod schema 文件（auth/vod/play/community/me/billing/realtime/ad/admin/common）+ repository contracts |
| P3 | shared/errors / utils | ✅ | claude | 2026-05-27 | errors 类层级 + 60+ ERROR_CODES + utils（fingerprint/hmac/slug/time）；112 单测全过 |
| P4 | NextAuth + Magic Code | ✅ | claude | 2026-05-27 | NextAuth v5 + PrismaAdapter + Credentials provider 包装 MagicCodeService（6 位码 + 5min TTL + 1/min 限频 + 5 次锁定）+ ConsoleEmailSender dev fallback |
| P4 | RBAC 中间件 | ✅ | claude | 2026-05-27 | rbac.ts (requireSession/requirePermission/hasPermission/isAdminRole) + apps/web/src/server/rbac-guard.ts (requireAdmin + handleApi) |
| P4 | 后台菜单守卫 | ✅ | claude | 2026-05-27 | admin/layout.tsx auth + isAdminRole 守卫，未登录跳 /login?next=...；/login + LoginForm 两步式 magic-code UI；audit.ts 服务端 AuditLog 写入；P5 的 3 个 admin API 全部接入 RBAC + AuditLog |
| P5 | 05-collector-integration.md | ✅ | claude | 2026-05-27 | 955 行 / 13 章节，含 V10 协议规约 + SourceAdapter 接口 + processItem 伪码 + 10 项决策 |
| P5 | JsonV10Adapter | ✅ | claude | 2026-05-27 | parse / mapVod / fetchList / fetchCategories / healthCheck；44 单测全过 |
| P5 | BullMQ 三队列 | ✅ | claude | 2026-05-27 | apps/collector：collect / merge / thumbnail，processItem 含 fingerprint 去重 + 单 collector Redis 锁 + 断点续采 |
| P5 | scheduler cron | ✅ | claude | 2026-05-27 | 6 cron（1h/6h 增量 + 周全采 + 10min 健康 + 每日热度衰减 + 每日日志清理）+ 自动冷却（successRate<0.3） |
| P5 | 后台采集面板 | ✅ | claude | 2026-05-27 | /admin/collect + 3 API + SSE 日志流；状态徽章 + 队列 stats + 一键触发；P4 接入后全部带 RBAC + AuditLog |
| P5.7 | 接真实 V10 站 + 全采验证 | ✅ | claude | 2026-05-27 | 红牛资源 hnm3u8 直链 collector（id=hongniu-hnm3u8）已入库 + 1h INCREMENTAL 通过（10 vod / 168 ep / 0 fail）+ 24h INCREMENTAL 通过（170 fetched / 160 inserted / 10 attached fingerprint 去重 / 0 fail / 9 pages）；总计 175 Vod / 5018 episodes / 全部 needParse=false 直链 m3u8 |
| P6 | layout + SpaceBackground | ✅ | claude | 2026-05-27 | (site) 路由组隔离前台/后台；三层星空（远静 CSS dots + 中动 canvas + 近粒子 cursor halo）尊重 prefers-reduced-motion + tab visibility 暂停；AuroraNav floating top-4 + 极光顶光 + scroll>24px backdrop 加深；Footer 简洁 |
| P6 | 共享 UI 组件 | ✅ | claude | 2026-05-27 | packages/ui 5 件（GlassCard 增强带 variant/glow/interactive，GlowButton cva 4 变体，RatingStar 三色调，FilterChip pressed 态，SkeletonPoster aurora-flow shimmer）+ cn util（clsx+tailwind-merge）；apps/web 7 件（MovieCard with rank, MovieRail 滚动雪条+羽化遮罩+悬浮箭头, HeroCarousel 6s 自动+30s pause, BackdropHero, SourceTabs 健康度灯, ListFilters URL state, Pagination 5-window） |
| P6 | 首页 / 列表 / 详情 | ✅ | claude | 2026-05-27 | / 首页 RSC + revalidate 600s（HeroCarousel 5 张 + 4 轨道：热映/热度榜 TOP10/高分/动漫专区）；/list/[type] SSG generateStaticParams ×6 + 地区/年份/排序 chip + 分页 24/页；/vod/[slug] ISR 3600s + BackdropHero + SourceTabs + EpisodeGrid + JSON-LD（Movie/TVSeries 自动）+ generateMetadata canonical/og；BFF /api/v1/{list,vod/[slug],vod/[slug]/sources,vod/[slug]/episodes} 4 个；Bundle 首页 113 kB / 列表 111 kB / 详情 111 kB（spec §3.5 红线 220 kB） |
| P7 | 06-player-integration.md | ⏳ | — | — | — |
| P7 | NebulaPlayer | ⏳ | — | — | — |
| P7 | ParserPool | ⏳ | — | — | — |
| P7 | CF Worker 防盗链 | ⏳ | — | — | — |
| P8 | realtime-server | ⏳ | — | — | — |
| P8 | DanmakuFilter | ⏳ | — | — | — |
| P9 | 后台 8 模块 UI | ⏳ | — | — | — |
| P9 | AuditLog 中间件 | ⏳ | — | — | — |
| P10 | StripeAdapter | ⏳ | — | — | — |
| P10 | PayPalAdapter | ⏳ | — | — | — |
| P10 | RedeemCodeAdapter | ⏳ | — | — | — |
| P10 | 卡密生成器 | ⏳ | — | — | — |
| P11 | 6 个广告位渲染 | ⏳ | — | — | — |
| P11 | 广告统计 | ⏳ | — | — | — |
| P12 | sitemap 分片 | ⏳ | — | — | — |
| P12 | JSON-LD | ⏳ | — | — | — |
| P13 | CommentTree | ⏳ | — | — | — |
| P13 | 片单 + 关注 | ⏳ | — | — | — |
| P14 | 用户中心 | ⏳ | — | — | — |
| P15 | Sentry / Prometheus | ⏳ | — | — | — |
| P15 | 灰度上线 | ⏳ | — | — | — |

---

## 8. 下一步行动建议

实施时建议按以下次序：

1. **先动手做 P1**（半天可完成）：把 monorepo 骨架 + docker compose 起来，让"现场"立起来
2. **再写 04-data-model.md**：把 spec 提到的"详细 schema"完整版落地，作为 P2 的输入
3. **批次 2 P2 + P3** 一起做：数据层和契约一起跑，互为校验
4. **批次 3 P4 / P5 / P6 三路并行**：是工期压力最大的批次，建议三人或三周时间窗
5. **批次 4 起**：每批次开工前重读锚点 + spec + 本文件「§7 进度表」对应批次行

> 当你说"开始实施"时，我会从 P1 开始落地。
