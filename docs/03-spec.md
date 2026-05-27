---
name: spec
description: Nebula Cinema 设计规格书（顶层）。汇总所有头脑风暴决策与子系统设计，作为实施计划（07-implementation-plan.md）的输入。
version: 1.0
last_updated: 2026-05-26
status: PENDING_REVIEW
---

# 🌌 Nebula Cinema · 设计规格书 (Spec)

> 本文件是头脑风暴阶段的最终产物，**所有实施工作以本文件为准**。
> 修改本文件需经用户明确同意。

## TL;DR

Nebula Cinema 是一个以「太空」为美学主题的在线观影站点，对标苹果 CMS（MacCMS V10），采用 **Next.js 14（Vercel 前台/后台 UI/BFF）+ VPS Worker（采集/弹幕/调度/DB/Redis/Meilisearch）的混合架构**。第一版即商用级（厚 MVP），覆盖前台、采集、播放器解析池、后台、会员、广告、SEO、防盗链、CDN，本站只持有元数据，视频流由采集源直连。

详细配套文档：
- [01-frontend-design.md](01-frontend-design.md) — 前端设计稿（已锁定）
- [04-data-model.md](04-data-model.md) — 完整 Prisma schema
- [05-collector-integration.md](05-collector-integration.md) — 采集子系统详细方案
- [06-player-integration.md](06-player-integration.md) — 播放与解析子系统详细方案
- [07-implementation-plan.md](07-implementation-plan.md) — 实施计划（待 writing-plans 产出）

---

## 1. 项目目标与边界

### 1.1 一句话定义

以「太空」为视觉主题的在线观影站点，类苹果 CMS（MacCMS V10）功能矩阵，强交互 / 高美观 / 多功能 / 可对接第三方采集站与播放器解析池。

### 1.2 核心需求（Requirements）

| # | 需求 | 来源 | 实现归属 |
|---|------|------|---------|
| R1 | 太空主题视觉（深空/星云/玻璃态/极光） | 用户 | §3.1（前端设计） |
| R2 | 强交互（视差/悬浮预览/极光导航/⌘K） | 用户 | §3.1 |
| R3 | 美观（OLED dark + Glassmorphism + Orbitron） | 用户 | §3.1 |
| R4 | 完整功能矩阵（前台 + 后台 + API） | 用户 | §3 全节 |
| R5 | 对接第三方采集站（V10 JSON 标准 + 插件化扩展） | 用户 | §5 采集 |
| R6 | 对接播放器与解析接口池 | 用户 | §6 播放 |
| R7 | 海外主部署 + 国内访问优化 + 不备案 | D2 | §2 部署 |
| R8 | 视频不本站托管，源直连 + Edge Worker 防盗链 | D3 | §6 |
| R9 | 中型规模，水平扩展 ready | D4 | §2 架构 |
| R10 | 满血档采集（全量+增量+智能调度+去重合并） | D6 | §5 |
| R11 | 多等级会员 + Stripe/PayPal/卡密 | D8 | §7 会员/支付 |
| R12 | 多角色 RBAC + 标准广告位 + 全套 SEO + 评论/弹幕/片单社区 | D9 | §8 |

### 1.3 非目标（Out of Scope）

- 不做 ICP 备案与国内本地化政策合规（采用海外主 + Cloudflare 中立路径）
- 不在本站托管视频文件（仅元数据 + 海报）
- MVP 不实现 V10 XML / HTML 抓取（仅留 Adapter 扩展点）
- MVP 不实现国内 OAuth（仅留 NextAuth Provider 扩展点）
- MVP 不做移动端原生 App（响应式 Web 即可）
- MVP 不做推荐系统的 ML 算法（仅基于 hot 字段 + 协同标签）

### 1.4 成功标准

- 上线即可商用：前台 6 大页面、后台 8 大模块、采集 V10 JSON 跑通至少 3 个真实源、Artplayer + 解析池播 m3u8/iframe 源可用、Stripe + PayPal + 卡密三通道 checkout 通过、Lighthouse SEO ≥ 90、Core Web Vitals 全绿
- 数据规模 30 万 Vod、日活 1 万、并发播放 500 时无明显性能问题
- 任意采集站挂掉不影响其他源；任一解析接口挂掉自动降级；CF Worker 防盗链可一键开关
- 后台 RBAC 五角色（super/ops/editor/auditor/user）权限严格隔离

---

## 2. 全局架构

### 2.1 部署拓扑（D10 决策：方案 C 混合）

```
Cloudflare DNS · WAF · CDN · R2 (海报缓存) · Workers (m3u8/ts 防盗链代理 + HMAC token)
        │
        ├─── Vercel · Next.js 14 (App Router)
        │       · 前台 RSC 页面（首页/详情/列表/搜索/播放/用户中心）
        │       · 后台 /admin/* UI
        │       · BFF API (Route Handlers)
        │       · Auth (NextAuth.js v5)
        │       · Stripe/PayPal Webhook
        │       · ISR + Sitemap + JSON-LD
        │
        └─── VPS · Docker Compose (4C8G, Hetzner/DO)
                · collector-worker × N (BullMQ 消费者：全量/增量/合并/缩略图)
                · realtime-server (WebSocket 弹幕 + Pub/Sub fanout)
                · scheduler (node-cron 触发任务 + 健康检查 + 热度衰减)
                · postgres 16 (主库)
                · redis 7 (缓存 + BullMQ + Pub/Sub)
                · meilisearch (全文索引)
                · caddy (反代 + 自动 HTTPS)
```

### 2.2 八大子系统职责矩阵

| # | 子系统 | 部署 | 单一职责 | 对外接口 |
|---|--------|------|---------|----------|
| ① | Web 前台 | Vercel | 用户观影 UI 6 大页面 | RSC + Client Components |
| ② | 管理后台 | Vercel | 影视/采集/用户/会员/广告/社区/统计 UI | `/admin/*` + RBAC |
| ③ | BFF API | Vercel Route Handlers | 读路径 + Auth + 支付 webhook + ISR | `/api/v1/*` REST |
| ④ | 采集 Worker | VPS | 全量/增量/合并/缩略图 BullMQ 消费 | 内部（Redis 队列） |
| ⑤ | 实时服务 | VPS | 弹幕 WS + 评论推送 + 在线人数 | `wss://realtime.<domain>` |
| ⑥ | 调度器 | VPS | node-cron 派发任务 + 健康检查 | 无对外接口 |
| ⑦ | 存储层 | VPS | Postgres + Redis | PgBouncer + Redis 协议 |
| ⑧ | 搜索层 | VPS | Meilisearch | HTTP 内网 |

**边界规则**：
- 子系统间仅通过对外接口通信，禁止跨系统直接 import 内部模块
- BFF API ↔ Worker：通过 Redis 队列入队（Vercel 函数不等待长任务）
- 所有子系统通过 `@nebula/shared` 共享 Zod schema 与业务类型
- DAO/Repository 抽象保证 DB/Redis/Meili 客户端可平滑替换

### 2.3 monorepo 仓库结构

```
nebula-cinema/
├─ apps/
│  ├─ web/              # Next.js 14（前台 + 后台 + BFF API）
│  ├─ collector/        # VPS Worker（BullMQ 消费者）
│  ├─ realtime/         # VPS WebSocket 弹幕服务
│  └─ scheduler/        # VPS node-cron 调度器
├─ packages/
│  ├─ db/               # Prisma schema + Repository 层
│  ├─ shared/           # Zod 契约 + 业务类型 + 常量
│  ├─ adapters/         # SourceAdapter / PlayerAdapter / PaymentAdapter
│  ├─ auth/             # NextAuth 配置 + Provider 扩展点
│  ├─ ui/               # 共享 UI 组件
│  └─ config/           # tsconfig / eslint / tailwind 共享
├─ infra/
│  ├─ docker-compose.yml
│  ├─ caddy/
│  ├─ cloudflare-worker/  # m3u8/ts 防盗链代理
│  └─ migrations/
├─ docs/
└─ turbo.json
```

### 2.4 技术栈锁定

**前端**：Next.js 14 App Router · Tailwind 3.4 · shadcn/ui · framer-motion · @tanstack/react-query · zustand · Artplayer · hls.js · mpegts.js · lucide-react · NextAuth.js v5

**后端 / Worker**：Node.js 20 · Prisma 5 · BullMQ · ioredis · Fastify (realtime) · ws · node-cron · pino · zod

**基础设施**：PostgreSQL 16 · Redis 7 · Meilisearch · Cloudflare (DNS/CDN/Workers/R2) · Resend · Stripe · PayPal · Sentry

---

## 3. 前台子系统（Web 前台 + UI 设计）

### 3.1 设计基线

视觉风格、配色 token、字体、组件清单、动画规范全部沿用 [01-frontend-design.md](01-frontend-design.md)，本节不重复。**任何 UI 实现以该文件为准**。

### 3.2 路由与页面契约

| 路由 | 渲染 | 关键数据 | SEO |
|------|------|---------|-----|
| `/` | RSC + 局部 Client | 焦点轮播 / Top10 / Bento / 横向轨道 × N | 静态 + revalidate 600s |
| `/vod/[slug]` | RSC + ISR | Vod + VodSource[] + Comment 首屏；按 `Vod.type` 自动选 Movie / TVSeries JSON-LD | ISR 3600s + JSON-LD |
| `/play/[slug]/[ep]/[srcId]` | Client (RSC 框架) | 集详情 + 弹幕 + 字幕 + 历史 | noindex |
| `/list/[type]` | RSC | Vod 网格 + 筛选 chips | 静态 + revalidate 600s |
| `/search` | Client (instant) | Meilisearch 联动 | noindex |
| `/playlist/[id]` | RSC + ISR | Playlist + items | ISR 1800s |
| `/user/*` | RSC（auth 守卫） | 个人中心多 Tab | noindex |
| `/admin/*` | RSC（RBAC 守卫） | 后台 8 模块 | noindex |
| `/sitemap.xml` | Route Handler | 动态分片索引 | — |
| `/robots.txt` | Static | — | — |

**为什么所有影视都走 `/vod/[slug]` 而不是 `/movie` `/series` 分目录**：`Vod.type` 已能区分（MOVIE/SERIES/ANIME/VARIETY/DOC/SHORT），单一路由减少前端重复实现，JSON-LD 在 `generateMetadata` 内根据 type 动态选择 schema 即可。

### 3.3 客户端状态边界

- **服务端拥有**：所有 SEO 关键数据（详情/列表/片单）走 RSC
- **客户端拥有**：播放器状态、弹幕轨、影院模式、用户选源/选集、命令面板
- **共享层**：React Query 缓存 BFF API 返回结果，避免重复请求
- **持久状态**：zustand `persist` 仅存影院模式开关、弹幕开关、字幕偏好

### 3.4 关键页面交互行为

**首页**：
- Hero 焦点轮播自动 6s 切换；用户操作后暂停 30s
- 横向轨道使用 `scroll-snap-x mandatory`，端点羽化遮罩，左右悬浮箭头
- 卡片 hover 500ms 后启动静默视频预览（muted/playsInline/preload=none，离开立刻 pause）
- 移动端禁视频预览，长按 500ms 触发详情浮层
- 三层星空：远静（CSS dots）/ 中动（canvas 流动）/ 近粒子（鼠标跟随，仅桌面）
- 尊重 `prefers-reduced-motion`：自动关粒子 + 关视差 + 动画降级 fade

**详情页**：
- Backdrop 模糊渐隐 60vh，海报 + Orbitron 大字片名 + 极光渐变描边
- `<SourceTabs>` 多线路切换 + 健康度指示灯（绿/黄/红）
- `<EpisodeGrid>` 三态：已看 / 当前 / 未看
- 评论区分页 cursor，楼中楼 2 层

**播放页**：
- Artplayer 16:9 全宽；3 秒无操作顶/底栏淡出
- 影院模式：外层容器降至 5% 亮度
- 切源/切集走 URL shallow routing，不重载页面，弹幕/字幕/进度无损迁移
- 弹幕轨经 WebSocket 实时推送，DB 拉历史片段（按时间窗口）

**用户中心**：
- 玻璃侧边栏导航
- 观影宇宙：累计观看时长 + 类型雷达图 + 月度热力图（visx）
- 继续观看：`useWatchHistory()` 拉最近 12 项，进度条 overlay

### 3.5 性能预算

| 指标 | 目标 |
|------|------|
| LCP（首页） | < 2.0s |
| INP | < 200ms |
| CLS | < 0.05 |
| Bundle（首页 first load JS） | < 220KB gzip |
| Lighthouse SEO | ≥ 90 |
| Lighthouse Best Practices | ≥ 90 |
| Lighthouse Accessibility | ≥ 90 |

---

## 4. 后台子系统（管理后台 UI + RBAC）

### 4.1 模块矩阵

| 模块 | 子页 | 关键功能 |
|------|------|---------|
| 仪表盘 | / | 今日播放/采集/订单/新增用户卡片，趋势图 |
| 影视管理 | /vod | 列表筛选、批量编辑、上下架、合并/拆分、SEO 覆盖 |
| 采集中心 | /collect | 采集站列表、任务队列、实时日志、解析池管理 |
| 用户与会员 | /user | 用户列表、权限分配、会员订阅、卡密生成 |
| 订单与支付 | /billing | 订单流水、退款、Stripe/PayPal 对账 |
| 广告管理 | /ads | 广告位、素材、投放时段、统计 |
| 社区审核 | /community | 评论审核、弹幕审核、举报、敏感词、片单 |
| 系统设置 | /system | RBAC 角色权限、友链、SEO 全局、敏感词、审计日志 |

### 4.2 RBAC 实现

- 5 个内置角色：`super` / `ops` / `editor` / `auditor` / `user`
- `Permission` 表用形如 `vod:edit`、`collect:run`、`billing:refund` 的 stringly key
- 后台菜单由 `useMenu()` 读当前用户 role.permissions 动态过滤
- API 路由用 `requirePermission('vod:edit')` 中间件守卫
- 所有写操作必写 `AuditLog`（actor / action / target / detail / ip / ua）

### 4.3 后台 UI 风格

- 沿用太空主题色板（深底 + 玻璃面），但**去掉粒子和视差**保证操作流畅
- 数据密集型表格使用 TanStack Table + 虚拟滚动
- 表单使用 react-hook-form + zod resolver，与 BFF 共享 contract schema
- 危险操作（删除/合并/退款）二次确认 + 输入名称匹配

---

## 5. 采集子系统

### 5.1 SourceAdapter 接口

详见 [05-collector-integration.md](05-collector-integration.md)，本节摘要。

```typescript
interface SourceAdapter {
  protocol: CollectProtocol;
  fetchCategories(ctx): Promise<RawCategory[]>;
  fetchList(params, ctx): Promise<RawListPage>;
  fetchDetail(ids, ctx): Promise<RawVod[]>;
  healthCheck(ctx): Promise<HealthReport>;
}
```

MVP 仅实现 `JsonV10Adapter`，但接口预留 `V10_XML` / `CUSTOM` 扩展位。新增协议**业务代码零改动**。

### 5.2 BullMQ 三队列

| 队列 | Worker 数 | 用途 |
|------|----------|------|
| `queue:collect` | 4 | 全量/增量/分类增量任务 |
| `queue:merge` | 2 | 指纹去重 + 多源字段权重合并 + 索引更新 |
| `queue:thumbnail` | 2 | 海报缓存到 R2 + BlurHash 生成 |

### 5.3 调度器（node-cron）

| Cron | 任务 |
|------|------|
| `7 * * * *` | 增量 1h（所有启用的源） |
| `13 */6 * * *` | 增量 6h（兜底漏采） |
| `23 3 * * 0` | 全量（每周日 03:23） |
| `*/10 * * * *` | 健康检查（采集站 + 解析池 ping） |
| `17 4 * * *` | 热度衰减 + 重算 |
| `41 5 * * *` | 清理 30 天前的采集日志 |

### 5.4 去重合并指纹

```typescript
fingerprint = sha1( normalize(title) + ':' + year + ':' + firstDirector )
```

- 归一化：trim / lowercase / 去空格 / 去中英文标点 / NFKC
- 命中已存在 Vod → 附加 VodSource，触发 merge 任务
- 字段冲突按 `Collector.weight` 权重覆盖
- 后台支持「手动拆分 / 手动合并」按钮

### 5.5 后台采集面板要点

- 采集站列表：状态灯、最近运行、成功率、总采集数、操作按钮
- 实时任务队列：RUNNING / PENDING 计数 + 实时日志滚动（SSE）
- 失败 3 次自动冷却（successRate < 0.3 → 暂停 + Webhook 告警）

### 5.6 防风险

- 限速 5 req/s 默认（p-limit）
- 单请求超时 10s
- 可选出站代理（部分海外源）
- UPSERT by `(collectorId, sourceCode)` 复合唯一键保证幂等
- 分页采集 checkpoint 落库，crash 续采

---

## 6. 播放与解析子系统

详见 [06-player-integration.md](06-player-integration.md)，本节摘要。

### 6.1 NebulaPlayer

Artplayer 包装为 `<NebulaPlayer>`，启用插件：弹幕 / 字幕 / Chromecast / Airplay / 自研 Ads / 自研 Cinema / 自研 SourceSwitcher。HLS 走 hls.js，FLV 走 mpegts.js，MP4 原生。

### 6.2 ParserPool（解析接口池）

- 后台维护 `ParserEndpoint` 表：`urlTemplate` / `priority` / `successRate` / `enabled`
- 调用顺序：`priority × successRate` 综合排序，逐个尝试直至命中
- Redis 滑动窗口（5 分钟）记录每个接口的成功率，调度器每 10 分钟主动健康检查
- 失败率 > 50% 自动降权并告警

### 6.3 防盗链（Cloudflare Worker）

- 子域：`proxy.<domain>`，路由 `/m3u8` 与 `/ts`
- HMAC-SHA256 token 验签：`HMAC(secret, url + expiresAt + sessionId)`，6 小时时效
  - `sessionId`：登录用户用 user.id，匿名用户用 BFF 签发的短期匿名 sid（cookie），保证 token 可绑定追责
  - 签发入口：`POST /api/v1/proxy/sign`（带 rate limit 防滥发）
- m3u8 改写：把内部 ts 链接也指向 worker，统一走代理
- 上游 ts 切片走 CF 边缘缓存（max-age=3600）
- 后台 `Collector.proxyMode = EDGE_WORKER` 即对该源所有线路启用

### 6.4 PlayerAdapter 抽象

`packages/adapters/player/` 接口先行，MVP 仅实现 `ArtplayerAdapter`，未来切 video.js / Plyr 不动业务。

### 6.5 多线路 / 多集 / 字幕 / 弹幕 / 进度

- URL 同构：`/play/[slug]/[ep]/[srcId]`，切换 shallow update
- 字幕：用户上传 .srt/.ass/.vtt → R2，OpenSubtitles 备选
- 弹幕：实时 WS 推送 + DB 历史窗口拉取
- 进度：`PUT /api/v1/play/progress` 节流 10 秒一次

### 6.6 会员限制

- 画质上限：根据 `user.vipLevel` 过滤 hls.js levels
- 同时设备数：Redis `device:<userId>` set
- VIP 跳过广告：插件 `vipExempt` 标志
- 试看：非 VIP 看付费片段时 `art.duration = 5*60`，超时弹会员引导

---

## 7. 用户 / 会员 / 支付子系统

### 7.1 Auth

NextAuth.js v5 + 自建 Magic Code 流：

```
POST /api/auth/email/request  → Resend 发 6 位码 → Redis SETEX 5min（限频 1/min）
POST /api/auth/email/verify   → 校验 → upsert User → Set-Cookie session
```

预留 `packages/auth/providers/` 给后续 OAuth 扩展。

### 7.2 会员等级（Plan）

| Code | 价 | 时长 | 特性 |
|------|----|----|------|
| FREE | 0 | ∞ | 720p / 含广告 / 1 设备 |
| MONTHLY | 4.99 | 30d | 1080p / 去广告 / 2 设备 |
| QUARTERLY | 12.99 | 90d | 1080p / 去广告 / 2 设备 |
| YEARLY | 39.99 | 365d | 4K HDR / 去广告 / 3 设备 / 离线 |
| LIFETIME | 199 | ∞ | 4K HDR Dolby / 去广告 / 5 设备 / 离线 / 弹幕特权 |

特性矩阵存 `Plan.features` JSON，前端 `useEntitlement(feature)` hook 统一判定。

### 7.3 PaymentAdapter

- `StripeAdapter`：Checkout Session + Subscription + Webhook
- `PayPalAdapter`：Orders v2 + Subscriptions + IPN
- `RedeemCodeAdapter`：本站卡密兑换

API：
```
POST /api/billing/checkout       { planId, channel } → checkoutUrl
POST /api/billing/redeem         { code } → subscription
POST /api/billing/webhook/stripe (Stripe-Signature 校验)
POST /api/billing/webhook/paypal (PayPal IPN 校验)
```

Webhook 入账走 `prisma.$transaction`，幂等键防重放。卡密格式 `NB-{batchPrefix}-{8位随机大写字母数字}`，DB 存哈希。

---

## 8. 广告 / SEO / 社区 / 实时

### 8.1 广告位（6 个标准位）

| 位置编码 | 位置 | 设备 |
|---------|------|------|
| `home_banner` | 首页 Hero 上方 | All |
| `list_inline` | 列表页每 12 项插入 | All |
| `detail_aside` | 详情页右栏 | Desktop |
| `player_preroll` | 播放前贴片（5s 跳过） | All |
| `player_pause` | 暂停弹出 | All |
| `player_corner` | 播放器右上角 | All |

`AdSlot.vipExempt = true` 时 VIP 免广告。客户端 IntersectionObserver 上报曝光。

### 8.2 SEO 全套

- ISR 详情页 `revalidate: 3600`，列表/首页 `revalidate: 600`
- JSON-LD：每个详情页 `<head>` 注入 Movie/TVSeries schema
- 动态 sitemap 分片：`/sitemap.xml` 索引 + `/sitemap-vod-N.xml` 每片 5 万 URL
- `generateMetadata` 输出 OG + Twitter Card，详情页用 backdrop 作 OG 图
- `SeoOverride` 表：运营单片覆盖 title/description/keywords

### 8.3 社区

- **评论**：详情页 `<CommentTree>` 楼中楼 2 层，cursor 分页，后台审核 + 敏感词高亮
- **片单**：用户创建公开/私密片单，可被收藏与关注，`/playlist/[id]` ISR + SEO
- **关注与信息流**：`Follow` 表 + 写时扩散到粉丝 Redis stream（中型规模够用）

### 8.4 实时服务（弹幕）

- 部署：VPS Docker `realtime-server`（Fastify + ws + ioredis）
- 协议：`wss://realtime.<domain>/danmaku?vodId=&episode=&token=<rtToken>`
  - **`rtToken`**：BFF 签发的短期 JWT（5 分钟有效，载荷含 sessionId/userId/vipLevel），与 §6.3 的 HMAC 防盗链 token **是两套独立体系，不要混用**
  - 续签：客户端到期前 30 秒调 `POST /api/v1/realtime/token` 续签
- fanout：发送方 → `PUBLISH danmaku:<vodId>:<ep>` → 所有 realtime 实例 SUBSCRIBE → 推订阅者
- 敏感词：DanmakuFilter aho-corasick 内存匹配，命中走 PENDING 审核
- 持久化：5 秒批量 INSERT 缓冲

---

## 9. BFF API 与契约

### 9.1 路由约定

```
/api/v1/vod/[slug]              GET
/api/v1/vod/[slug]/sources      GET
/api/v1/vod/[slug]/episodes     GET
/api/v1/vod/[slug]/comments     GET POST
/api/v1/vod/[slug]/danmakus     GET
/api/v1/list                    GET (?type&region&year&sort&page)
/api/v1/search                  GET (?q&type&page)
/api/v1/parse                   POST (auth, rate-limited)
/api/v1/proxy/sign              POST (auth, HMAC token 签发)
/api/v1/play/progress           PUT
/api/v1/me/*                    用户中心读写
/api/v1/admin/*                 管理后台写操作（RBAC）
/api/v1/auth/*                  NextAuth
/api/v1/billing/*               Checkout / Webhook / Redeem
```

### 9.2 契约

所有 endpoint 用 Zod schema 双向校验，定义在 `packages/shared/src/contracts/`，TS 类型自动派生供前后端共用。

### 9.3 缓存策略

| 层 | 内容 | TTL | 失效 |
|----|------|-----|------|
| CF CDN | 静态资源 / R2 海报 | 30d | 路径 hash |
| ISR | 详情/分类页 HTML | 1h | revalidatePath on update |
| Redis | 热门列表 / 首页推荐 | 10m | 调度器主动刷新 |
| Redis | 单 Vod 聚合详情 | 5m | UPDATE Vod 后 DEL |
| Memory (Worker) | 敏感词表 | 1h | 后台改写 publish |
| HTTP | API 列表响应 | 60s | stale-while-revalidate |

---

## 10. 监控与运维

- **错误**：Sentry（前台 + Worker + Realtime）
- **日志**：pino → stdout → docker logs；可选 vector 转推 Cloudflare Logpush
- **指标**：Prometheus pull（worker / realtime 暴露 `/metrics`）+ Grafana Cloud 免费档
- **告警**：采集失败连续 N 次 / 解析池可用率 < 70% / 5xx 比例突增 → Discord/Telegram Webhook
- **备份**：Postgres pg_dump 每日 → R2 异地保留 30 天；Redis 仅缓存可丢

---

## 11. 决策记录摘要（D1-D10）

| # | 决策 | 理由 |
|---|------|------|
| D1 | 厚 MVP 第一版即商用级 | 用户希望一次到位，按子系统并行推进 |
| D2 | 海外主 + Cloudflare 国内优化 | 不备案、采集源不限、支付通道多元 |
| D3 | 视频源直连，本站只存元数据 | 零带宽成本、法律风险低 |
| D4 | 中型规模起步，水平扩展 ready | DAO/Repository 抽象保证迁移路径 |
| D5 | 采集协议 V10 JSON + Adapter 插件化 | 90% 资源站兼容，扩展点预留 XML/HTML |
| D6 | 满血档采集（全/增/智能/合并） | 多源同片归并到同 vod_id，多线路并存 |
| D7 | Artplayer + ParserPool + Edge Worker 防盗链 | UI 主题契合 + 商用级可用性 |
| D8 | 邮箱验证码 + 多等级会员 + Stripe/PayPal/卡密 | 国际化 + 代理/分销渠道 |
| D9 | RBAC + 6 标准广告位 + 全套 SEO + 评论/弹幕/片单 | 商用级运营 + Google 收录 + 用户黏性 |
| D10 | 方案 C 混合（Vercel + VPS Worker） | 前台吃 Vercel 红利，重活 VPS 不受 serverless 限制 |

---

## 12. 风险与缓解

| 风险 | 影响 | 缓解 |
|------|------|------|
| 采集站频繁挂掉 | 内容更新断档 | 多源 + 健康检查 + 冷却机制 + 告警 |
| 解析接口集体不可用 | 加密源播不了 | 多接口池 + 自动降级 + 后台一键禁用源 |
| Vercel ↔ VPS 网络抖动 | 详情页加载慢 | DB 经 PgBouncer 池化 + ISR 兜底 + Redis 聚合缓存 |
| Cloudflare Worker 流量飙升 | 月费失控 | 仅严格防盗链源启用 + HMAC token 限频 |
| 版权 / DMCA 投诉 | 内容下架 / 域名 takedown | 不持有片源 + 收到投诉立即下架 + 备域名 |
| 采集源协议升级 | Adapter 失效 | Adapter 接口与单元测试覆盖 + 后台告警异常字段 |
| 弹幕滥用 | 影响体验 / 法律 | 敏感词过滤 + 审核 + 用户举报 + 封禁机制 |

---

## 13. 实施分解（送给 writing-plans 的输入）

按子系统分解为独立的实施 Plan，每个 Plan 可独立交付与验证：

| Plan # | 子系统 | 依赖 | 关键产出 |
|--------|--------|------|---------|
| P1 | 基础设施与 monorepo | — | turbo + pnpm + Docker Compose + CI |
| P2 | 数据层（packages/db） | P1 | Prisma schema 迁移 + Repository |
| P3 | 共享契约（packages/shared） | P1 | Zod 契约 + TS 类型 |
| P4 | Auth 子系统 | P2,P3 | 邮箱验证码登录 + RBAC 中间件 |
| P5 | 采集子系统 | P2,P3 | SourceAdapter + BullMQ 三队列 + 调度器 |
| P6 | 前台基础页面（首页 + 列表 + 详情） | P2,P3,P4 | 沿用前端设计稿，太空主题 + 视差 |
| P7 | 播放与解析子系统 | P2,P3,P5 | NebulaPlayer + ParserPool + CF Worker |
| P8 | 实时弹幕服务 | P2,P3 | WebSocket + Redis Pub/Sub |
| P9 | 后台管理（8 模块 UI） | P2,P3,P4,P5 | 影视/采集/用户/广告/社区/订单/系统 |
| P10 | 会员与支付 | P2,P3,P4 | Plan + Stripe + PayPal + 卡密 |
| P11 | 广告子系统 | P2,P3,P9 | 6 位标准位 + 渲染 + 曝光统计 |
| P12 | SEO + Sitemap + JSON-LD | P2,P6 | ISR + 结构化数据 + 分片 sitemap |
| P13 | 社区（评论 + 片单 + 关注） | P2,P3,P4,P6 | 楼中楼评论 + 公开片单 + 信息流 |
| P14 | 用户中心 | P2,P3,P4,P6,P13 | 观影宇宙仪表盘 + 历史 + 收藏 |
| P15 | 监控与告警 | 全部 | Sentry + Prometheus + Grafana + Webhook |

依赖图（建议并行批次）：

```
批次 1：P1（地基）
批次 2：P2 P3（基础包）
批次 3：P4（Auth）+ P5（采集）+ P6（前台基础） 三路并行
批次 4：P7（播放）+ P8（实时）+ P9（后台 UI） 并行
批次 5：P10 P11 P12 P13 P14 多路并行
批次 6：P15 收尾监控
```

writing-plans 阶段将为每个 Plan 产出独立的实施计划文件。

---

## 14. 验收清单

上线前必过：
- [ ] 6 大前台页面在 4 个断点（375/768/1024/1440）显示正常
- [ ] 至少接入 3 个真实 V10 JSON 采集源，全量+增量+合并去重均可用
- [ ] Artplayer 播放 m3u8 / mp4 / iframe 三种源类型成功
- [ ] 解析池命中失败可自动降级到下一接口
- [ ] CF Worker 防盗链代理可一键开关，HMAC token 6 小时时效正常
- [ ] 邮箱验证码登录 + 5 等级会员 + Stripe/PayPal/卡密 三通道 checkout 通过
- [ ] 后台 5 角色权限严格隔离，所有写操作有 AuditLog
- [ ] 6 个广告位渲染正常，VIP 免广告生效
- [ ] Lighthouse SEO ≥ 90，Core Web Vitals 全绿
- [ ] sitemap.xml 分片可访问，JSON-LD 通过 Google Rich Results 测试
- [ ] 弹幕 WS 在两个浏览器窗口实时互通，敏感词进 PENDING
- [ ] Sentry 接入 + Prometheus 指标 + 失败告警 Webhook 验证
