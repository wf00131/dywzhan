---
name: data-model
description: Nebula Cinema 数据模型完整规格。基于 03-spec.md §2.2 摘要展开为全部表、索引、迁移策略、Repository 接口。是 P2 实施的唯一权威来源。
version: 1.0
last_updated: 2026-05-27
status: PENDING_REVIEW
---

# 🗄️ Nebula Cinema · 数据模型完整规格

> 本文是 [03-spec.md](03-spec.md) §2.2 的展开版,作为 P2 数据层落地（Prisma schema / migration / Repository / seed）的唯一输入。
> 所有字段 / 索引 / 关系一旦写入 schema,变更必须经过 brainstorm 流程更新本文。

---

## 0. 总览

### 0.1 设计原则（不可漂移）

1. **主键全用 cuid()** — 26 字符 URL 安全 + 时间有序 + 无 sharding 冲突
2. **DAO/Repository 抽象** — 业务代码不直接 import Prisma；接口在 `@nebula/shared/contracts/repository`,实现在 `@nebula/db/repository`
3. **聚合根边界清晰** — 跨聚合关联仅通过 ID,Repository 不做跨域 join
4. **软删除限定** — 仅 `User` / `Vod` / `Comment` / `Danmaku` 软删；其他直删
5. **审计强制** — 所有后台写操作必写 `AuditLog`,中间件实现非业务代码主动调用
6. **时间字段统一** — `createdAt: DateTime @default(now())` + `updatedAt: DateTime @updatedAt`,UTC 存储,渲染时本地化
7. **Decimal vs Float** — 金额一律 Decimal(10,2),评分用 Float(精度无所谓)
8. **JSON 字段限制** — 仅用于 Plan.features / Setting.value / AdCreative.content / AuditLog.detail 这几个 schema-evolving 场景
9. **枚举落库为 Postgres ENUM** — 比字符串省空间且类型安全

### 0.2 8 个聚合域

| # | 域 | 聚合根 | 子实体 | 主用途 |
|---|-----|--------|--------|--------|
| 1 | 影视核心 | Vod | VodSource / VodEpisode / Credit / Still | 元数据 + 多源线路 + 演员 + 剧照 |
| 2 | 内容分类 | Category / Tag / Region / Person | — | 影视的多维分类与人物档案 |
| 3 | 采集系统 | Collector | CollectJob / CollectLog / CategoryMap / ParserEndpoint | 多源抓取 + 解析池 |
| 4 | 用户与权限 | User | Account / Session / Role / Permission | Auth + RBAC |
| 5 | 会员与支付 | Subscription / Order | Plan / Payment / Refund / RedeemCode | 订阅与营收 |
| 6 | 观影行为 | WatchHistory / Favorite / Rating / Playlist | PlaylistItem / Follow | 用户行为与社交关系 |
| 7 | 社区互动 | Comment / Danmaku | DanmakuFilter / Report | 评论楼中楼 + 弹幕 + 举报 |
| 8 | 运营系统 | AdSlot / Setting | AdCreative / AdImpression / FriendLink / SeoOverride / AuditLog / Feed | 广告 / 配置 / 信息流 / 审计 |

### 0.3 ER 简图

```
┌─────────────── 内容生产 ───────────────┐
│                                       │
│  Collector ──► CollectJob ──► Vod ────┼──► Category / Tag / Region
│       │            │           │      │
│       └► CategoryMap           ├──► VodSource ──► VodEpisode
│                                ├──► Credit  ──► Person
│                                └──► Still
│                                       │
│  ParserEndpoint  ◄─ 播放时调用 ◄──────┤
└───────────────────────────────────────┘

┌─────────────── 用户侧 ────────────────┐
│                                       │
│  User ──► Role ──► Permission         │
│   │                                   │
│   ├──► Subscription ──► Plan          │
│   ├──► Order ──► Payment ──► Refund   │
│   ├──► RedeemCode (used_by)           │
│   ├──► WatchHistory ──► Vod           │
│   ├──► Favorite ──► Vod               │
│   ├──► Rating ──► Vod                 │
│   ├──► Playlist ──► PlaylistItem ─► Vod│
│   ├──► Follow (self)                  │
│   ├──► Comment ──► Vod (+parent self) │
│   ├──► Danmaku ──► Vod                │
│   └──► Feed (信息流入项)              │
└───────────────────────────────────────┘

┌─────────────── 运营侧 ────────────────┐
│  AdSlot ──► AdCreative ──► AdImpression                │
│  Setting (KV) / FriendLink / SeoOverride / AuditLog    │
│  DanmakuFilter / Report                                │
└────────────────────────────────────────────────────────┘
```

---

## 1. 影视核心域（聚合根：Vod）

### 1.1 Vod (影视主表)

```prisma
model Vod {
  id           String     @id @default(cuid())
  slug         String     @unique                     // SEO 友好 URL: /vod/[slug]
  title        String                                 // 主名
  titleAlt     String?                                // 副名 / 原名
  year         Int?
  region       String?                                // ISO 国家码或常见地区名（CN/US/JP/HK/...）
  language     String?                                // 主语言（zh-CN / en / ja / ...）
  duration     Int?                                   // 分钟（电影）；剧集为单集时长
  rating       Float?                                 // 评分 0-10，多源加权平均
  ratingCount  Int        @default(0)                 // 参与评分人数（包含外部源 + 站内）
  type         VodType
  status       VodStatus  @default(FINISHED)
  poster       String?                                // 海报 URL（已缓存到 R2 后此处指向 R2）
  backdrop     String?                                // 横版背景图（详情页 BackdropHero）
  trailer      String?                                // 预告片 URL
  intro        String?    @db.Text                    // 剧情简介
  director     String?                                // 冗余字段，便于列表页快速展示
  cast         String?    @db.Text                    // 冗余字段，多人 ， 分隔
  releaseDate  DateTime?                              // 上映日期
  fingerprint  String     @unique                     // 去重指纹 (sha1)
  hot          Float      @default(0)                 // 热度分（每日衰减 + 行为加分）
  isPublished  Boolean    @default(true)              // 上下架
  deletedAt    DateTime?                              // 软删
  createdAt    DateTime   @default(now())
  updatedAt    DateTime   @updatedAt

  categories     VodCategory[]
  tags           VodTag[]
  sources        VodSource[]
  credits        Credit[]
  stills         Still[]
  watchHistory   WatchHistory[]
  favorites      Favorite[]
  ratings        Rating[]
  comments       Comment[]
  danmakus       Danmaku[]
  playlistItems  PlaylistItem[]
  seoOverride    SeoOverride?

  @@index([type, isPublished, createdAt])
  @@index([type, hot])
  @@index([year])
  @@index([region])
  @@index([deletedAt])
}

enum VodType {
  MOVIE
  SERIES
  ANIME
  VARIETY
  DOC
  SHORT
}

enum VodStatus {
  ONGOING       // 连载中
  FINISHED      // 已完结
  UPCOMING      // 即将上映
}
```

**字段决策说明**：
- `slug` 由 `title + year` 经 slugify 生成（中文用拼音转写 + 无重复保证）；首次入库时确定，永不变化
- `cast` / `director` 冗余存储是为了列表页避免 N 次 join Person 表；详细演员信息走 `Credit` → `Person`
- `fingerprint` 计算方式见 §3.4，UNIQUE 约束保证采集器去重
- `hot` 单独存而不实时算，调度器每天衰减一次（0.95 系数）+ 收到播放/收藏行为时增加
- 集（VodEpisode）通过 `VodSource` 间接拥有；查询某 Vod 的全部集需走 source 关系

**索引设计**：

| 索引 | 查询场景 |
|------|---------|
| `(type, isPublished, createdAt)` | 列表页"最新"按类型筛选 |
| `(type, hot)` | 首页"热门"按类型筛选 |
| `(year)` | 筛选 chip "年份" |
| `(region)` | 筛选 chip "地区" |
| `(deletedAt)` | 软删过滤（is null = 可见） |

### 1.2 VodSource (多采集源线路)

```prisma
model VodSource {
  id          String     @id @default(cuid())
  vodId       String
  collectorId String
  sourceCode  String                                  // 该源在采集站的原始 vod_id
  qualityTag  String?                                 // "极速" / "蓝光" / "4K" / "原声" 等
  priority    Int        @default(0)                  // 越大越优先展示，0=普通
  health      Int        @default(100)                // 0-100 健康度（最近播放成功率）
  lastPlayAt  DateTime?                               // 最近一次成功播放时间
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt

  vod         Vod        @relation(fields: [vodId], references: [id], onDelete: Cascade)
  collector   Collector  @relation(fields: [collectorId], references: [id])
  episodes    VodEpisode[]

  @@unique([collectorId, sourceCode])                 // 同源同 ID 只能有一条
  @@index([vodId, priority])                          // 详情页按优先级取线路
  @@index([health])                                   // 健康度低的源单独排查
}
```

**为什么 `(collectorId, sourceCode)` UNIQUE 而不是 `(vodId, collectorId)`**：同一影片在同一采集站可能有多个独立条目（例如电影"黑客帝国"在某站有 1080p 版和 4K 版两个 vod_id），各自独立成线路。指纹合并时不强制把它们合并到同一 VodSource。

### 1.3 VodEpisode (集)

```prisma
model VodEpisode {
  id        String     @id @default(cuid())
  sourceId  String
  index     Int                                       // 第几集，1-based
  title     String?                                   // 自定义集名："第1集" / "序章" / 特典名
  url       String                                    // 原始播放地址（m3u8/mp4/iframe）
  needParse Boolean    @default(false)                // 是否走解析池
  duration  Int?                                      // 秒；可选
  createdAt DateTime   @default(now())

  source    VodSource  @relation(fields: [sourceId], references: [id], onDelete: Cascade)

  @@unique([sourceId, index])
  @@index([sourceId, index])
}
```

电影类型也用 VodEpisode 表，仅 1 条记录 `index = 1`,保持 schema 统一。

### 1.4 Person / Credit (演员与角色)

```prisma
model Person {
  id        String   @id @default(cuid())
  slug      String   @unique
  name      String                                    // 主名
  aliases   String?                                   // 别名（English / 旧名等，| 分隔）
  avatar    String?                                   // R2 头像
  bio       String?  @db.Text
  birthday  DateTime?
  region    String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  credits   Credit[]

  @@index([name])
}

model Credit {
  id        String     @id @default(cuid())
  vodId     String
  personId  String
  role      CreditRole
  character String?                                   // 仅 ACTOR 时有：饰演角色名
  order     Int        @default(0)                    // 主演排序

  vod       Vod        @relation(fields: [vodId], references: [id], onDelete: Cascade)
  person    Person     @relation(fields: [personId], references: [id])

  @@unique([vodId, personId, role])
  @@index([vodId, role, order])
  @@index([personId])
}

enum CreditRole {
  ACTOR
  DIRECTOR
  WRITER
  PRODUCER
  COMPOSER
  CINEMATOGRAPHER
}
```

**为什么单独建 Person + Credit 而不只用 Vod.cast 字符串**：演员页 `/person/[slug]` 是 SEO 长尾页，需要按演员反查作品列表；同一演员跨片名字一致，避免拼写差异。

### 1.5 Still (剧照画廊)

```prisma
model Still {
  id        String   @id @default(cuid())
  vodId     String
  url       String                                    // R2 URL
  caption   String?
  width     Int?
  height    Int?
  blurHash  String?                                   // 占位骨架
  order     Int      @default(0)
  createdAt DateTime @default(now())

  vod       Vod      @relation(fields: [vodId], references: [id], onDelete: Cascade)

  @@index([vodId, order])
}
```

---

## 2. 内容分类域（Category / Tag / Region 字典 + 多对多关联）

### 2.1 Category (分类树)

```prisma
model Category {
  id        String   @id @default(cuid())
  slug      String   @unique                          // SEO: /list/[slug]
  name      String                                    // 显示名："动作片"
  parentId  String?                                   // 自引用，支持二级分类
  type      VodType?                                  // 限定该分类仅适用某 VodType（null=全部）
  order     Int      @default(0)
  icon      String?                                   // lucide 图标名 / SVG URL
  enabled   Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  parent    Category?     @relation("CategoryTree", fields: [parentId], references: [id])
  children  Category[]    @relation("CategoryTree")
  vods      VodCategory[]
  maps      CategoryMap[]

  @@index([parentId, order])
  @@index([type, enabled, order])
}

model VodCategory {
  vodId      String
  categoryId String

  vod        Vod      @relation(fields: [vodId], references: [id], onDelete: Cascade)
  category   Category @relation(fields: [categoryId], references: [id], onDelete: Cascade)

  @@id([vodId, categoryId])
  @@index([categoryId])
}
```

**为什么允许二级分类**：苹果 CMS 默认有"动作片"→"武打片/枪战片"这种细分；本站允许但 MVP 仅初始化一级（运营可按需建二级）。

### 2.2 Tag (扁平标签)

```prisma
model Tag {
  id        String   @id @default(cuid())
  slug      String   @unique
  name      String   @unique                          // "热血" / "经典" / "黑帮" / "穿越"
  hot       Float    @default(0)                      // 标签热度（按引用次数衰减）
  createdAt DateTime @default(now())

  vods      VodTag[]

  @@index([hot])
}

model VodTag {
  vodId String
  tagId String

  vod   Vod @relation(fields: [vodId], references: [id], onDelete: Cascade)
  tag   Tag @relation(fields: [tagId], references: [id], onDelete: Cascade)

  @@id([vodId, tagId])
  @@index([tagId])
}
```

**Category vs Tag**：
- Category 是**结构化分类**（互斥度高，每片 1-3 个），用于一级筛选 chip
- Tag 是**自由标签**（每片可有 5-15 个），用于 SEO 长尾词 + "相关推荐"算法

### 2.3 Region (地区字典)

地区原本可以裸字符串存 Vod.region,但建独立字典表为了：
1. 国旗 emoji / SVG 图标统一
2. 翻译（中英文显示名）
3. 筛选 chip 时按热度排序

```prisma
model Region {
  id        String   @id @default(cuid())
  code      String   @unique                          // ISO 3166-1 alpha-2: "CN" "US" "JP"; 或自定义 "HK" "TW"
  nameZh    String                                    // "中国大陆"
  nameEn    String                                    // "Mainland China"
  flag      String?                                   // 国旗 emoji 或 SVG URL
  hot       Float    @default(0)
  enabled   Boolean  @default(true)
  order     Int      @default(0)

  @@index([enabled, order])
}
```

> Vod.region 仍存 code（如 "CN"）而不是外键；Region 表只是 UI 渲染时按 code lookup。这样旧数据不带外键约束限制。

---

## 3. 采集系统域（聚合根：Collector）

### 3.1 Collector (采集站)

```prisma
model Collector {
  id           String           @id @default(cuid())
  name         String                                 // 显示名："极速资源站"
  apiUrl       String                                 // V10 JSON 接口完整 URL
  protocol     CollectProtocol  @default(V10_JSON)
  weight       Int              @default(50)          // 字段冲突合并权重 0-100
  enabled      Boolean          @default(true)
  schedule     String?                                // cron 表达式，覆盖默认调度（可选）
  proxyMode    ProxyMode        @default(NONE)        // 防盗链代理开关
  referer      String?                                // 默认 Referer
  userAgent    String?                                // 默认 UA
  rateLimit    Int              @default(5)           // req/s 限速
  timeoutMs    Int              @default(10000)
  successRate  Float            @default(1.0)         // 滑动窗口成功率（最近 100 次任务）
  totalCount   Int              @default(0)           // 累计入库 vod 数
  lastRunAt    DateTime?
  lastError    String?          @db.Text
  cooledUntil  DateTime?                              // 冷却到期时间（successRate < 0.3 触发）
  createdAt    DateTime         @default(now())
  updatedAt    DateTime         @updatedAt

  jobs         CollectJob[]
  sources      VodSource[]
  categoryMaps CategoryMap[]

  @@index([enabled, cooledUntil])
}

enum CollectProtocol {
  V10_JSON                                            // MVP 唯一实现
  V10_XML                                             // 预留扩展点
  CUSTOM                                              // 预留：插件化 HTML 抓取
}

enum ProxyMode {
  NONE                                                // 前端 referer/ua 伪装即可
  EDGE_WORKER                                         // 走 Cloudflare Worker 代理
}
```

### 3.2 CollectJob (采集任务)

```prisma
model CollectJob {
  id          String         @id @default(cuid())
  collectorId String
  type        CollectType
  status      JobStatus      @default(PENDING)
  param       Json?                                   // 增量参数：{ h: 24, t: "1", page: 1 }
  fetched     Int            @default(0)              // 拉取条数
  inserted    Int            @default(0)              // 新建 Vod
  updated     Int            @default(0)              // 更新已存在 Vod
  attached    Int            @default(0)              // 命中 fingerprint 附加 VodSource
  failed      Int            @default(0)              // 失败条数
  startedAt   DateTime?
  finishedAt  DateTime?
  error       String?        @db.Text
  checkpoint  Json?                                   // 断点续采：{ page: 5, lastSourceCode: "12345" }
  createdAt   DateTime       @default(now())

  collector   Collector      @relation(fields: [collectorId], references: [id])
  logs        CollectLog[]

  @@index([collectorId, status, createdAt])
  @@index([status, createdAt])                        // 后台仪表盘"实时任务队列"
}

enum CollectType {
  FULL                                                // 全量
  INCREMENTAL_HOUR                                    // 按小时增量（h=N）
  INCREMENTAL_CATEGORY                                // 按分类增量（t=ID）
  MANUAL                                              // 后台手动触发的单条任务
}

enum JobStatus {
  PENDING
  RUNNING
  SUCCESS
  FAILED
  CANCELLED
}
```

### 3.3 CollectLog (任务日志)

```prisma
model CollectLog {
  id        String     @id @default(cuid())
  jobId     String
  level     LogLevel
  message   String     @db.Text
  detail    Json?
  createdAt DateTime   @default(now())

  job       CollectJob @relation(fields: [jobId], references: [id], onDelete: Cascade)

  @@index([jobId, createdAt])
  @@index([level, createdAt])                         // 全局排查"最近的 ERROR"
}

enum LogLevel {
  DEBUG
  INFO
  WARN
  ERROR
}
```

CollectLog 30 天后由调度器清理（spec §5.3 cron）。

### 3.4 ParserEndpoint (解析接口池)

```prisma
model ParserEndpoint {
  id           String   @id @default(cuid())
  name         String                                 // "通用 jx1" / "蓝光 jx2"
  urlTemplate  String                                 // "https://jx.xxx.com/?url={url}"
  priority     Int      @default(0)                   // 越大越优先
  enabled      Boolean  @default(true)
  successRate  Float    @default(1.0)
  avgLatency   Int      @default(0)                   // ms
  testUrl      String?                                // 健康检查用的固定 URL
  lastCheckAt  DateTime?
  lastError    String?  @db.Text
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@index([enabled, priority])
}
```

### 3.5 CategoryMap (源分类 ←→ 本站分类映射)

```prisma
model CategoryMap {
  id            String     @id @default(cuid())
  collectorId   String
  sourceTypeId  String                                // 源里的 type_id（数字字符串）
  sourceName    String                                // 源里的 type_name（"动作片"）
  categoryId    String                                // 本站 Category.id
  createdAt     DateTime   @default(now())

  collector     Collector  @relation(fields: [collectorId], references: [id], onDelete: Cascade)
  category      Category   @relation(fields: [categoryId], references: [id])

  @@unique([collectorId, sourceTypeId])
  @@index([categoryId])
}
```

### 3.6 去重指纹算法（完整规约）

文档级算法，由 `@nebula/shared/utils/fingerprint.ts` 实现：

```typescript
function fingerprint(vod: { title: string; year?: number | null; director?: string | null; titleAlt?: string | null }): string {
  const norm = (s: string | null | undefined): string =>
    (s ?? '')
      .normalize('NFKC')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '')
      .replace(/[【】《》「」『』""''「」·•・…—–\-_~`@#$%^&*()+=|\\\/[\]{}<>?:;.,!]/g, '');

  const firstDirector = norm(vod.director).split(/[，,、|/&]/)[0] ?? '';
  const yearKey = vod.year ?? '';
  const primaryKey = [norm(vod.title), yearKey, firstDirector].join(':');

  return crypto.createHash('sha1').update(primaryKey, 'utf8').digest('hex');
}
```

**归一化规则**：
| 步骤 | 规则 | 例子 |
|-----|------|-----|
| 1 | NFKC 规范化 | "ＡＢＣ" → "ABC" |
| 2 | 小写 | "Matrix" → "matrix" |
| 3 | trim + 内部空白删除 | " 三 体 " → "三体" |
| 4 | 删除标点 / 装饰符号 | "黑客帝国-1999" → "黑客帝国1999" |
| 5 | 取第一导演（多导演取第一个） | "沃卓斯基,沃卓斯基" → "沃卓斯基" |

**边界场景**：
- 同名不同年（"无间道 2002" / "无间道 2 2003"）→ 不同 fingerprint，正确不合并
- 港版陆版同年同名（"色，戒"）→ 相同 fingerprint，合并到同一 Vod，多线路并存（行为正确）
- 翻拍同名（"教父 1972" / "教父 2025"）→ 不同 fingerprint，年份不同，正确分开
- 别名 / titleAlt 不参与 fingerprint，但参与全文搜索（Meilisearch 索引）；命中错误时后台支持手动合并/拆分

**手动操作**：
- 后台「合并」：选 2+ Vod，选目标 Vod，将其他 Vod 的 sources 改归到目标 Vod，原 Vod 软删
- 后台「拆分」：选某 Vod 的 1+ source，新建 Vod 容纳，重新计算 fingerprint（拆分后人为加 `splitTag` 字段确保下次采集不再合并；MVP 简化为"软删原指纹后重生 cuid 形式的不可碰撞指纹"）

---

## 4. 用户与权限域（User / Auth / RBAC）

### 4.1 User (用户主表)

```prisma
model User {
  id            String     @id @default(cuid())
  email         String     @unique
  emailVerified DateTime?                             // 首次验证码登录后的时间戳
  name          String?
  avatar        String?                               // R2 头像
  bio           String?    @db.Text
  roleId        String     @default("user")           // 默认 user 角色
  banned        Boolean    @default(false)
  banReason     String?
  lastLoginAt   DateTime?
  lastLoginIp   String?
  loginCount    Int        @default(0)
  deletedAt    DateTime?                              // 软删（保留评论/弹幕显示"已注销"）
  createdAt     DateTime   @default(now())
  updatedAt     DateTime   @updatedAt

  role          Role           @relation(fields: [roleId], references: [id])
  accounts      Account[]
  sessions      Session[]
  subscriptions Subscription[]
  orders        Order[]
  redeemed      RedeemCode[]   @relation("UsedBy")
  watchHistory  WatchHistory[]
  favorites     Favorite[]
  ratings       Rating[]
  playlists     Playlist[]
  comments      Comment[]
  danmakus      Danmaku[]
  reports       Report[]
  followers     Follow[]       @relation("Follower")
  following     Follow[]       @relation("Following")
  feeds         Feed[]
  auditLogs     AuditLog[]

  @@index([roleId])
  @@index([deletedAt])
  @@index([createdAt])
}
```

**软删策略**：用户主动注销 → `deletedAt` 设当前时间，email 改为 `deleted-{cuid}@nebula.local` 释放原邮箱，`name` 改为 "已注销用户"。评论/弹幕保留显示但作者点不进资料。

### 4.2 Account / Session (NextAuth 标准表)

```prisma
model Account {
  id                 String  @id @default(cuid())
  userId             String
  type               String                            // "oauth" / "email" / "credentials"
  provider           String                            // "email" / "google" / "github"
  providerAccountId  String                            // 第三方 ID 或 email
  refresh_token      String? @db.Text
  access_token       String? @db.Text
  expires_at         Int?
  token_type         String?
  scope              String?
  id_token           String? @db.Text
  session_state      String?
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt

  user               User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
  @@index([userId])
}

model Session {
  id           String   @id @default(cuid())
  sessionToken String   @unique
  userId       String
  expires      DateTime
  ip           String?
  userAgent    String?  @db.Text
  deviceLabel  String?                                 // "iPhone Safari" / "MacBook Chrome"
  createdAt    DateTime @default(now())

  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, expires])
  @@index([expires])                                   // 清理过期 session 的 cron
}

model VerificationToken {
  identifier String                                    // email
  token      String   @unique                          // 6 位数字码或 magic link token
  expires    DateTime
  createdAt  DateTime @default(now())

  @@unique([identifier, token])
  @@index([expires])
}
```

注：MVP 仅 email 验证码登录。`Account` / `VerificationToken` 是 NextAuth 标准 schema，提前建好为后续 OAuth 扩展铺路。

### 4.3 Role / Permission (RBAC)

```prisma
model Role {
  id          String   @id                            // "super" / "ops" / "editor" / "auditor" / "user"
  name        String                                  // "超级管理员"
  description String?
  isSystem    Boolean  @default(false)                // 系统内置不可删
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  permissions RolePermission[]
  users       User[]
}

model Permission {
  id          String   @id                            // "vod:edit" / "collect:run" / "billing:refund"
  name        String                                  // "编辑影视"
  description String?
  group       String                                  // "影视管理" / "采集中心" / "财务" - 后台菜单分组用
  createdAt   DateTime @default(now())

  roles       RolePermission[]

  @@index([group])
}

model RolePermission {
  roleId       String
  permissionId String
  createdAt    DateTime @default(now())

  role         Role       @relation(fields: [roleId], references: [id], onDelete: Cascade)
  permission   Permission @relation(fields: [permissionId], references: [id], onDelete: Cascade)

  @@id([roleId, permissionId])
  @@index([permissionId])
}
```

**5 个内置角色 + 完整权限矩阵**（seed 数据）：

| Role | 描述 | 权限范围 |
|------|------|---------|
| `super` | 超管 | 全部权限（包括财务退款 / 删除用户 / 角色管理） |
| `ops` | 运营 | 影视编辑、采集触发、广告投放、社区审核、卡密生成；不含财务 / 用户管理 |
| `editor` | 编辑 | 仅影视元数据编辑、SEO 覆盖；不含上下架 / 删除 |
| `auditor` | 审核 | 评论/弹幕/举报审核；不含其他 |
| `user` | 普通用户 | 无后台权限 |

**Permission 字符串约定**：`<resource>:<action>` 格式。MVP 内置 25+ permissions：

```
vod:read      vod:edit       vod:publish     vod:delete     vod:merge
collect:read  collect:run    collect:edit    collect:delete
parser:read   parser:edit
user:read     user:edit      user:ban        user:delete
role:edit     role:read
billing:read  billing:refund
ad:read       ad:edit        ad:publish
community:audit  community:delete
setting:read  setting:edit
audit:read
```

---

## 5. 会员与支付域（Plan / Subscription / Order / Payment / RedeemCode）

### 5.1 Plan (会员等级)

```prisma
model Plan {
  id           String   @id @default(cuid())
  code         String   @unique                       // "FREE" / "MONTHLY" / "QUARTERLY" / "YEARLY" / "LIFETIME"
  name         String                                 // "月卡"
  description  String?
  priceUSD     Decimal  @db.Decimal(10, 2)            // 价格（美元）
  priceCNY     Decimal? @db.Decimal(10, 2)            // 可选人民币价（卡密兑换显示用）
  durationDays Int                                    // 0 = 终身
  features     Json                                   // 见下方 features 结构
  enabled      Boolean  @default(true)
  isDefault    Boolean  @default(false)               // FREE 标记 true,新注册自动绑
  order        Int      @default(0)                   // 价格表显示顺序
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  subscriptions Subscription[]
  redeemCodes   RedeemCode[]
  orders        Order[]

  @@index([enabled, order])
}
```

**`features` JSON 结构**（schema-evolving 字段，前端 `useEntitlement(key)` hook 按 key 查）：

```typescript
interface PlanFeatures {
  adFree: boolean;                    // 是否免广告
  maxQuality: '720p' | '1080p' | '4k' | 'dolby';   // 画质上限
  maxDevices: number;                 // 同时设备数
  offlineDownload: boolean;           // 离线下载
  preRollSkip: boolean;               // 跳过贴片广告
  danmakuPrivilege: boolean;          // 弹幕特权（彩色 / 置顶 / 自定义字体）
  earlyAccess: boolean;               // 抢先看
  exclusiveBadge?: string;            // 专属徽章 emoji 或 SVG URL
  customNotes?: string;               // 运营备注
}
```

### 5.2 Subscription (用户订阅)

```prisma
model Subscription {
  id              String        @id @default(cuid())
  userId          String
  planId          String
  startsAt        DateTime
  endsAt          DateTime?                           // null = 终身
  status          SubStatus
  source          SubSource                           // 来源通道
  externalId      String?                             // Stripe sub_xxx / PayPal token / 卡密 ID
  autoRenew       Boolean       @default(false)       // 自动续费（仅 Stripe / PayPal 有意义）
  cancelledAt     DateTime?
  cancelReason    String?
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  user            User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  plan            Plan          @relation(fields: [planId], references: [id])
  orders          Order[]

  @@index([userId, status, endsAt])                   // 查"当前生效订阅"
  @@index([endsAt])                                   // cron 扫即将过期
  @@index([status])
}

enum SubStatus {
  ACTIVE
  EXPIRED
  CANCELLED
  PENDING                                              // 已下单未付款
}

enum SubSource {
  STRIPE
  PAYPAL
  REDEEM_CODE
  GIFT                                                 // 后台手动赠送
  MANUAL                                               // 后台手动调整
}
```

**用户当前等级判定**（Repository 方法）：

```typescript
async function currentPlan(userId: string): Promise<Plan> {
  const sub = await prisma.subscription.findFirst({
    where: {
      userId,
      status: 'ACTIVE',
      OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
    },
    orderBy: { plan: { priceUSD: 'desc' } },          // 取价位最高的（防止用户买了多个）
    include: { plan: true },
  });
  return sub?.plan ?? freePlan;
}
```

### 5.3 Order / Payment / Refund

```prisma
model Order {
  id              String        @id @default(cuid())
  userId          String
  planId          String
  subscriptionId  String?                             // 创建后回填
  status          OrderStatus
  channel         PayChannel
  amountUSD       Decimal       @db.Decimal(10, 2)
  amountCNY       Decimal?      @db.Decimal(10, 2)    // 卡密订单填人民币
  currency        String        @default("USD")
  description     String?
  metadata        Json?                               // checkout 来源页 / 推广 ID 等
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  user            User          @relation(fields: [userId], references: [id])
  plan            Plan          @relation(fields: [planId], references: [id])
  subscription    Subscription? @relation(fields: [subscriptionId], references: [id])
  payments        Payment[]
  refunds         Refund[]

  @@index([userId, createdAt])
  @@index([status, createdAt])
  @@index([channel, status])
}

enum OrderStatus {
  PENDING                                              // 已创建未支付
  PAID                                                 // 已支付（Webhook 已入账）
  CANCELLED                                            // 用户取消或超时
  REFUNDED                                             // 已退款（部分或全部）
}

enum PayChannel {
  STRIPE
  PAYPAL
  REDEEM_CODE
  MANUAL
}

model Payment {
  id            String      @id @default(cuid())
  orderId       String
  externalId    String                                // Stripe pi_xxx / PayPal txn_xxx / 卡密 batch_id
  channel       PayChannel
  amountUSD     Decimal     @db.Decimal(10, 2)
  status        PayStatus
  paidAt        DateTime?
  raw           Json                                  // webhook 原 payload，留证用
  createdAt     DateTime    @default(now())
  updatedAt     DateTime    @updatedAt

  order         Order       @relation(fields: [orderId], references: [id])

  @@unique([channel, externalId])                     // webhook 幂等键
  @@index([orderId])
}

enum PayStatus {
  PENDING
  SUCCESS
  FAILED
  REFUNDING
  REFUNDED
}

model Refund {
  id            String      @id @default(cuid())
  orderId       String
  amountUSD     Decimal     @db.Decimal(10, 2)
  reason        String?
  externalId    String?                               // 通道返回的退款 ID
  status        RefundStatus
  refundedAt    DateTime?
  operatorId    String?                               // 触发退款的管理员
  raw           Json?
  createdAt     DateTime    @default(now())
  updatedAt     DateTime    @updatedAt

  order         Order       @relation(fields: [orderId], references: [id])

  @@index([orderId])
  @@index([status, createdAt])
}

enum RefundStatus {
  PENDING
  SUCCESS
  FAILED
}
```

**支付幂等键**：Webhook 进来时 Stripe `event.id` / PayPal `transaction_id` 写入 `Payment.externalId`，UNIQUE 约束防 webhook 重发导致重复入账。Webhook handler 走 `prisma.$transaction` 同时创建 Order → Payment → Subscription 三条记录。

### 5.4 RedeemCode (卡密)

```prisma
model RedeemCode {
  id          String     @id @default(cuid())
  code        String     @unique                      // "NB-A1B2-X8Y3Z9K2"
  codeHash    String     @unique                      // sha256(code)，登录态外不暴露原码
  planId      String
  batchId     String                                  // 同一批生成的批次 ID
  prefix      String                                  // 批次前缀，便于代理识别
  faceValue   String?                                 // 显示面额："月卡 / ¥30 / 30 天"
  validityDays Int                                    // 兑换后从兑换日起算的有效天数（0 = 终身）
  status      CodeStatus  @default(UNUSED)
  usedById    String?
  usedAt      DateTime?
  expiresAt   DateTime?                               // 卡密自身过期（未使用前的有效截止）
  generatedBy String?                                 // 生成此卡密的管理员
  createdAt   DateTime    @default(now())

  plan        Plan        @relation(fields: [planId], references: [id])
  usedBy      User?       @relation("UsedBy", fields: [usedById], references: [id])

  @@index([batchId])
  @@index([status, expiresAt])
  @@index([usedById])
}

enum CodeStatus {
  UNUSED
  USED
  EXPIRED
  REVOKED                                              // 后台撤销
}
```

**卡密生成策略**：
- 批量生成：后台传 `{ planId, count, prefix, expiresAt }`,生成 `count` 条
- 格式 `NB-{prefix4}-{random8}`：`NB-2605-A1B2X8Y3` (12 位 + 2 个连字符)
- `code` 明文短期保留（用于导出 CSV 给代理），但落库前同时算 `codeHash`，**兑换校验只用 codeHash**
- 导出 CSV 后建议运营标记"已分发"，导出过的批次不允许再次明文导出
- 后台支持作废批次：`updateMany({ batchId, status: REVOKED })`

---

## 6. 观影行为域（WatchHistory / Favorite / Rating / Playlist / Follow）

### 6.1 WatchHistory (观看历史 + 进度)

```prisma
model WatchHistory {
  id            String     @id @default(cuid())
  userId        String
  vodId         String
  episodeIndex  Int        @default(1)
  sourceId      String?                               // 当前用的线路（断电续看用）
  position      Int        @default(0)                // 秒
  duration      Int        @default(0)                // 秒
  finished      Boolean    @default(false)            // position / duration > 0.95 自动置 true
  watchedAt     DateTime   @default(now())            // 最近一次观看时间（=updatedAt 但语义更清楚）
  updatedAt     DateTime   @updatedAt

  user          User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  vod           Vod        @relation(fields: [vodId], references: [id], onDelete: Cascade)

  @@unique([userId, vodId])                           // 一个用户对一部剧只有一条历史
  @@index([userId, watchedAt])                        // "继续观看"按时间倒排
  @@index([vodId])
}
```

**写入策略**：播放器每 10 秒 PUT `/api/v1/play/progress`,Repository 用 upsert `(userId, vodId)`,只更新 `episodeIndex / position / duration / finished / sourceId`。

### 6.2 Favorite (收藏)

```prisma
model Favorite {
  userId    String
  vodId     String
  createdAt DateTime @default(now())

  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  vod       Vod      @relation(fields: [vodId], references: [id], onDelete: Cascade)

  @@id([userId, vodId])
  @@index([userId, createdAt])
  @@index([vodId])                                    // "多少人收藏了这部"
}
```

### 6.3 Rating (用户评分)

```prisma
model Rating {
  id        String   @id @default(cuid())
  userId    String
  vodId     String
  score     Int                                       // 1-10
  comment   String?  @db.Text                         // 短评（可选）
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  vod       Vod      @relation(fields: [vodId], references: [id], onDelete: Cascade)

  @@unique([userId, vodId])
  @@index([vodId, score])
}
```

注：用户改评分后,触发 Vod.rating 重算（取站内 Rating 平均 + 外部源加权,权重比 0.7:0.3）。重算异步走 BullMQ。

### 6.4 Playlist / PlaylistItem (片单)

```prisma
model Playlist {
  id          String         @id @default(cuid())
  userId      String
  slug        String         @unique                  // SEO: /playlist/[slug]
  title       String
  cover       String?                                 // 封面（用户上传或自动取首项海报）
  description String?        @db.Text
  isPublic    Boolean        @default(true)
  hot         Float          @default(0)              // 收藏 + 浏览衰减
  itemCount   Int            @default(0)              // 冗余字段
  followers   Int            @default(0)              // 被收藏数（冗余）
  createdAt   DateTime       @default(now())
  updatedAt   DateTime       @updatedAt

  user        User           @relation(fields: [userId], references: [id], onDelete: Cascade)
  items       PlaylistItem[]

  @@index([userId, isPublic])
  @@index([isPublic, hot])                            // 片单广场
  @@index([slug])
}

model PlaylistItem {
  id          String     @id @default(cuid())
  playlistId  String
  vodId       String
  order       Int        @default(0)
  note        String?    @db.Text                     // 用户对这部片的备注
  createdAt   DateTime   @default(now())

  playlist    Playlist   @relation(fields: [playlistId], references: [id], onDelete: Cascade)
  vod         Vod        @relation(fields: [vodId], references: [id], onDelete: Cascade)

  @@unique([playlistId, vodId])
  @@index([playlistId, order])
}
```

### 6.5 Follow (关注)

```prisma
model Follow {
  followerId  String                                  // 谁关注（粉丝）
  followingId String                                  // 关注谁（被关注者）
  createdAt   DateTime @default(now())

  follower    User     @relation("Follower", fields: [followerId], references: [id], onDelete: Cascade)
  following   User     @relation("Following", fields: [followingId], references: [id], onDelete: Cascade)

  @@id([followerId, followingId])
  @@index([followingId])                              // 查"谁关注了我"
}
```

---

## 7. 社区互动域（Comment / Danmaku / Report / DanmakuFilter）

### 7.1 Comment (评论 + 楼中楼)

```prisma
model Comment {
  id          String         @id @default(cuid())
  userId      String
  vodId       String
  parentId    String?                                 // 楼中楼根
  rootId      String?                                 // 整棵树的根（便于"展开本楼"）
  content     String         @db.Text
  rating      Int?                                    // 评论时附带评分 1-10（可选）
  likeCount   Int            @default(0)
  replyCount  Int            @default(0)              // 直接子回复数（冗余）
  status      CommentStatus  @default(VISIBLE)
  ip          String?
  userAgent   String?        @db.Text
  hiddenBy    String?                                 // 隐藏者（管理员）
  hiddenAt    DateTime?
  hiddenReason String?
  createdAt   DateTime       @default(now())
  updatedAt   DateTime       @updatedAt

  user        User           @relation(fields: [userId], references: [id], onDelete: Cascade)
  vod         Vod            @relation(fields: [vodId], references: [id], onDelete: Cascade)
  parent      Comment?       @relation("CommentReplies", fields: [parentId], references: [id])
  replies     Comment[]      @relation("CommentReplies")

  @@index([vodId, status, createdAt])                 // 详情页评论列表（cursor 分页）
  @@index([userId, createdAt])                        // 用户主页"最近评论"
  @@index([parentId])
  @@index([rootId, createdAt])                        // "展开本楼"
}

enum CommentStatus {
  VISIBLE
  HIDDEN                                               // 后台隐藏（用户可见但带提示）
  PENDING                                              // 命中敏感词，待审核
  DELETED                                              // 软删（用户自删）
}
```

**楼中楼策略**：前端默认展示 2 层，超过 2 层折叠"展开本楼"按钮，点开按 `rootId` 拉全部回复。`replyCount` 冗余存以避免每次查 count(*)。

### 7.2 Danmaku (弹幕)

```prisma
model Danmaku {
  id           String         @id @default(cuid())
  userId       String?                                // 允许匿名（仅游客模式）但 MVP 强制登录
  vodId        String
  episodeIndex Int            @default(1)
  time         Float                                  // 视频时间点（秒）
  text         String
  color        String         @default("#FFFFFF")
  mode         DanmakuMode    @default(SCROLL)
  fontSize     Int            @default(14)            // 12/14/16/18
  status       CommentStatus  @default(VISIBLE)
  ip           String?
  createdAt    DateTime       @default(now())

  user         User?          @relation(fields: [userId], references: [id], onDelete: SetNull)
  vod          Vod            @relation(fields: [vodId], references: [id], onDelete: Cascade)

  @@index([vodId, episodeIndex, time])                // 拉某集时间窗口弹幕（核心查询）
  @@index([userId, createdAt])
  @@index([status, createdAt])                        // 后台审核 PENDING
}

enum DanmakuMode {
  SCROLL                                               // 滚动
  TOP                                                  // 顶部固定
  BOTTOM                                               // 底部固定
}
```

**热查询索引** `(vodId, episodeIndex, time)`：播放器每次拉某集弹幕走时间窗口扫描（如 `time BETWEEN 0 AND 60` 拉前 60 秒），毫秒级响应。

### 7.3 DanmakuFilter (敏感词)

```prisma
model DanmakuFilter {
  id          String     @id @default(cuid())
  pattern     String                                  // 关键词或 /regex/ 标记
  isRegex     Boolean    @default(false)
  scope       FilterScope @default(BOTH)              // 评论 / 弹幕 / 都
  action      FilterAction @default(PENDING)          // 命中后的处置
  enabled     Boolean    @default(true)
  hitCount    Int        @default(0)                  // 命中累计
  description String?
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt

  @@index([enabled, scope])
}

enum FilterScope {
  COMMENT
  DANMAKU
  BOTH
}

enum FilterAction {
  PENDING                                              // 进审核队列
  HIDDEN                                               // 静默隐藏
  REPLACE                                              // 替换为 ***（需 replaceWith 字段；MVP 暂略）
  BAN                                                  // 命中即封号（极端词）
}
```

启动时全量加载到内存（aho-corasick），后台改写时 publish "filter:reload" 让所有 worker 重新加载。

### 7.4 Report (举报)

```prisma
model Report {
  id          String       @id @default(cuid())
  reporterId  String
  targetType  ReportTarget
  targetId    String                                  // commentId / danmakuId / userId 之一（软外键，无 FK 约束）
  reason      ReportReason
  detail      String?      @db.Text
  status      ReportStatus @default(PENDING)
  handlerId   String?
  handledAt   DateTime?
  resolution  String?
  createdAt   DateTime     @default(now())

  reporter    User         @relation(fields: [reporterId], references: [id])

  @@index([status, createdAt])
  @@index([targetType, targetId])
  @@index([reporterId])
}

enum ReportTarget {
  COMMENT
  DANMAKU
  USER
}

enum ReportReason {
  SPAM
  PORN
  POLITICS
  HARASSMENT
  COPYRIGHT
  OTHER
}

enum ReportStatus {
  PENDING
  RESOLVED
  REJECTED
}
```

**软外键说明**：`targetId` 不带 Prisma `@relation` 约束,而是按 `targetType` 在 ReportRepository 内做条件查询：

```typescript
async function loadTarget(report: Report) {
  switch (report.targetType) {
    case 'COMMENT': return commentRepo.byId(report.targetId);
    case 'DANMAKU': return danmakuRepo.byId(report.targetId);
    case 'USER':    return userRepo.byId(report.targetId);
  }
}
```

权衡：失去 ON DELETE CASCADE,但获得 schema 灵活性（未来加新 target 类型不动表）。被举报对象删除时,Report 由调度器周期清理孤儿数据。

---

## 8. 运营系统域（AdSlot / Setting / FriendLink / SeoOverride / Feed / AuditLog）

### 8.1 AdSlot / AdCreative / AdImpression (广告)

```prisma
model AdSlot {
  id          String       @id                        // 固定枚举值见下表
  name        String                                  // 显示名
  description String?
  device      AdDevice     @default(ALL)
  dimensions  String?                                  // "1920x280"
  enabled     Boolean      @default(true)
  vipExempt   Boolean      @default(true)             // VIP 是否免广告
  createdAt   DateTime     @default(now())
  updatedAt   DateTime     @updatedAt

  creatives   AdCreative[]
}

enum AdDevice {
  ALL
  DESKTOP
  MOBILE
  TABLET
}
```

**6 个内置 AdSlot ID**（seed 数据，不可删）：

| id | 位置 | 设备 | 推荐尺寸 |
|----|------|------|---------|
| `home_banner` | 首页 Hero 上方 | ALL | 1920×280 / 750×120 |
| `list_inline` | 列表页每 12 项插入 | ALL | 海报比例 (2:3) |
| `detail_aside` | 详情页右栏 | DESKTOP | 300×600 |
| `player_preroll` | 播放前贴片（5s 跳过） | ALL | 视频 |
| `player_pause` | 暂停弹出 | ALL | 640×360 |
| `player_corner` | 播放器右上角小角标 | ALL | 100×100 |

```prisma
model AdCreative {
  id          String           @id @default(cuid())
  slotId      String
  type        AdType
  content     String           @db.Text              // image URL / HTML / video URL / inline script / AdSense slot
  link        String?                                  // 点击跳转
  altText     String?                                  // a11y
  startsAt    DateTime?
  endsAt      DateTime?
  weight      Int              @default(1)            // 同 slot 多素材按权重轮播
  enabled     Boolean          @default(true)
  vipMinLevel String?                                  // 限定仅某等级以下用户看到
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt

  slot        AdSlot           @relation(fields: [slotId], references: [id], onDelete: Cascade)
  impressions AdImpression[]

  @@index([slotId, enabled, startsAt, endsAt])
}

enum AdType {
  IMAGE
  HTML
  VIDEO
  SCRIPT
  ADSENSE
}

model AdImpression {
  id          String     @id @default(cuid())
  creativeId  String
  userId      String?                                  // 匿名用户为 null
  vodId       String?                                  // 在哪部影片下展示（player_* slot 才有）
  event       AdEvent
  ip          String?
  userAgent   String?    @db.Text
  createdAt   DateTime   @default(now())

  creative    AdCreative @relation(fields: [creativeId], references: [id], onDelete: Cascade)

  @@index([creativeId, event, createdAt])              // 后台统计：曝光 / 点击 / 跳过
  @@index([userId, createdAt])
}

enum AdEvent {
  VIEW
  CLICK
  SKIP
  COMPLETE                                             // 视频广告完播
}
```

**统计推迟到 ClickHouse**：MVP 阶段 AdImpression 走 Postgres,假设广告流量上来后单独迁到 ClickHouse 列存。当前预留索引保证 30 天查询能撑住。

### 8.2 Setting (KV 全局配置)

```prisma
model Setting {
  key       String   @id                              // "site.name" / "auth.code_ttl_seconds" / ...
  value     Json
  category  String                                    // "site" / "auth" / "billing" / "seo" / "ad"
  description String?
  updatedAt DateTime @updatedAt

  @@index([category])
}
```

**关键 setting key**（seed）：

```
site.name              "Nebula Cinema"
site.tagline           "太空主题在线观影"
site.icp               null
site.email             "noreply@nebula.local"

auth.code_ttl_seconds  300
auth.rate_limit_per_min 1

billing.refund_enabled true
billing.cards_redeem_enabled true

seo.default_title      "Nebula Cinema · 太空主题在线观影"
seo.default_desc       "..."
seo.og_image           "/og-default.png"

ad.global_enabled      true

community.comment_enabled true
community.danmaku_enabled true
community.playlist_enabled true
```

后台可在线修改 → `Setting.updatedAt` 触发 web BFF 缓存失效（Redis pub `setting:reload`）。

### 8.3 FriendLink (友链)

```prisma
model FriendLink {
  id        String   @id @default(cuid())
  name      String
  url       String
  logo      String?
  category  String?                                    // "影视站" / "技术博客" / ...
  order     Int      @default(0)
  enabled   Boolean  @default(true)
  createdAt DateTime @default(now())

  @@index([enabled, order])
}
```

### 8.4 SeoOverride (单影片 SEO 覆盖)

```prisma
model SeoOverride {
  id          String   @id @default(cuid())
  vodId       String   @unique
  title       String?
  description String?  @db.Text
  keywords    String?
  ogImage     String?
  noindex     Boolean  @default(false)
  customJsonLd Json?                                   // 自定义 JSON-LD（覆盖默认 Movie schema）
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  vod         Vod      @relation(fields: [vodId], references: [id], onDelete: Cascade)
}
```

### 8.5 Feed (信息流)

写时扩散表，关注体系产生的信息流。

```prisma
model Feed {
  id          String     @id @default(cuid())
  userId      String                                   // 信息流的接收者（粉丝）
  actorId     String                                   // 触发者（被关注的人）
  type        FeedType
  refType     String                                   // "playlist" / "comment" / "rating"
  refId       String                                   // 关联实体 ID
  payload     Json?                                    // 缩略信息：{ title, cover, ... }
  readAt      DateTime?                                // 用户已读时间
  createdAt   DateTime   @default(now())

  user        User       @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt])                         // 信息流时间倒排
  @@index([userId, readAt])                            // 未读筛选
  @@index([refType, refId])                            // 删除原内容时清理 feed
}

enum FeedType {
  NEW_PLAYLIST
  PLAYLIST_UPDATE
  NEW_COMMENT
  NEW_RATING
  ANNOUNCEMENT                                         // 系统公告（运营推送）
}
```

**写时扩散触发点**（业务事件 → 写 Feed 给所有 follower）：
- 用户发布公开 Playlist
- 用户在某 Vod 下评论且评论评分 ≥ 8（高分推荐）
- 系统公告（管理员后台批量推）

写时扩散在中型规模（万级用户、单用户万粉以下）成本可控。爆款用户（>1w 粉丝）后续切读时聚合。

### 8.6 AuditLog (审计日志)

```prisma
model AuditLog {
  id        String   @id @default(cuid())
  actorId   String?                                    // 后台操作者
  action    String                                     // "vod.edit" / "billing.refund" 等
  target    String?                                    // 目标资源 ID 或 URL
  detail    Json?                                      // 变更前后 diff / 业务上下文
  ip        String?
  userAgent String?  @db.Text
  createdAt DateTime @default(now())

  actor     User?    @relation(fields: [actorId], references: [id])

  @@index([actorId, createdAt])
  @@index([action, createdAt])
  @@index([target])
}
```

**强制要求**：所有 admin 写操作经 BFF 中间件自动写 AuditLog,业务代码不主动调用。`detail` 字段记录变更前后差异（用 `fast-json-patch` 计算 diff）。

---

## 9. 索引策略汇总

按"读密集 / 写密集 / 双密集"分类的关键查询路径：

### 9.1 读密集（高频前台查询）

| 查询场景 | 索引 |
|---------|------|
| 首页"最新"按类型 | `Vod (type, isPublished, createdAt DESC)` |
| 首页"热门"按类型 | `Vod (type, hot DESC)` |
| 列表页筛选 | `Vod (year)` `Vod (region)` |
| 详情页拉线路 | `VodSource (vodId, priority DESC)` |
| 详情页选集 | `VodEpisode (sourceId, index)` |
| 详情页评论分页 | `Comment (vodId, status, createdAt DESC)` |
| 播放器拉弹幕窗口 | `Danmaku (vodId, episodeIndex, time)` |
| 用户中心继续观看 | `WatchHistory (userId, watchedAt DESC)` |
| 用户中心收藏 | `Favorite (userId, createdAt DESC)` |
| 全文搜索 | Meilisearch（不在 PG） |

### 9.2 写密集（采集 + 用户行为）

| 写操作 | 优化 |
|-------|------|
| 采集 UPSERT Vod | `Vod.fingerprint UNIQUE` |
| 采集 UPSERT VodSource | `(collectorId, sourceCode) UNIQUE` |
| 播放进度 PUT | `WatchHistory (userId, vodId)` UNIQUE 走 upsert |
| 弹幕发送 | `Danmaku` 表批量 INSERT（5 秒缓冲一次） |
| AdImpression | 30 天后清理 / 迁出 ClickHouse |
| Webhook 入账 | `Payment (channel, externalId)` UNIQUE 防重 |

### 9.3 后台密集（管理面板）

| 查询场景 | 索引 |
|---------|------|
| 采集任务队列 | `CollectJob (status, createdAt DESC)` |
| 采集站列表 | `Collector (enabled, cooledUntil)` |
| 待审评论 | `Comment (status, createdAt)` 过滤 PENDING |
| 待审弹幕 | `Danmaku (status, createdAt)` 过滤 PENDING |
| 订单流水 | `Order (status, createdAt DESC)` `Order (channel, status)` |
| 用户搜索 | `User (email)` UNIQUE，按 email/name LIKE 查 |
| 审计日志 | `AuditLog (actorId, createdAt)` `AuditLog (action, createdAt)` |

### 9.4 Meilisearch 索引

不存在 PG,在 Meilisearch 单独维护。3 个索引：

```typescript
// vod 索引（影视全文搜索）
{
  uid: 'vod',
  primaryKey: 'id',
  searchableAttributes: ['title', 'titleAlt', 'director', 'cast', 'intro'],
  filterableAttributes: ['type', 'year', 'region', 'rating', 'isPublished'],
  sortableAttributes: ['hot', 'createdAt', 'rating'],
  rankingRules: ['words', 'typo', 'proximity', 'attribute', 'sort', 'exactness'],
  // attribute 加权（搜索时 title 命中权重高于 intro）
  ranking: { title: 5, titleAlt: 3, director: 2, cast: 1, intro: 1 },
}

// person 索引
{
  uid: 'person',
  primaryKey: 'id',
  searchableAttributes: ['name', 'aliases'],
  filterableAttributes: ['region'],
}

// playlist 索引
{
  uid: 'playlist',
  primaryKey: 'id',
  searchableAttributes: ['title', 'description'],
  filterableAttributes: ['isPublic'],
  sortableAttributes: ['hot', 'createdAt'],
}
```

写入时机：
- Vod 入库 / 更新 / 软删 → 同步 Meili `vod` 索引
- Person 表变更 → 同步 `person`
- Playlist 公开 / 更新 → 同步 `playlist`
- 同步走 BullMQ `queue:meili` 队列（避免阻塞主流程）

---

## 10. 数据生命周期

| 实体 | 生命周期 | 策略 |
|------|---------|------|
| Vod | 长期 | 软删（deletedAt）；下架 isPublished=false |
| VodSource / VodEpisode | 跟随 Vod | 硬级联删（onDelete: Cascade） |
| User | 长期 | 软删；email 改为 deleted-{cuid}@nebula.local 释放原邮箱 |
| Session | 短期 | 30 天 expires；cron 每天清过期 |
| VerificationToken | 极短 | 5 分钟 expires；cron 每小时清过期 |
| WatchHistory | 长期 | 永久保留（用户中心需要） |
| Comment / Danmaku | 长期 | 软删（status=DELETED） |
| CollectJob | 90 天 | cron 每周清过期 |
| CollectLog | 30 天 | cron 每天清过期 |
| AdImpression | 90 天 PG / 之后 ClickHouse | cron 每周迁移 |
| AuditLog | 365 天 | cron 每月归档（导 R2 后删 PG） |
| Feed | 30 天 | cron 每天清已读 + 超 30 天未读 |
| Order / Payment / Refund | 永久 | 法律/财务合规 |

---

## 11. Repository 接口设计

接口在 `@nebula/shared/contracts/repository/`,实现在 `@nebula/db/repository/`。每个聚合域一个 Repository,**业务代码只 import 接口,不 import 实现**。

### 11.1 命名约定

```typescript
// packages/shared/src/contracts/repository/VodRepository.ts
export interface VodRepository {
  // 单条
  byId(id: string): Promise<Vod | null>;
  bySlug(slug: string): Promise<Vod | null>;
  byFingerprint(fp: string): Promise<Vod | null>;

  // 列表
  list(params: VodListParams): Promise<PaginatedResult<Vod>>;
  listHot(type?: VodType, limit?: number): Promise<Vod[]>;
  listLatest(type?: VodType, limit?: number): Promise<Vod[]>;

  // 写
  create(input: VodCreateInput): Promise<Vod>;
  update(id: string, input: VodUpdateInput): Promise<Vod>;
  publish(id: string, published: boolean): Promise<void>;
  softDelete(id: string): Promise<void>;
  merge(targetId: string, sourceIds: string[], operatorId: string): Promise<Vod>;

  // 关系操作
  attachSource(vodId: string, source: VodSourceInput): Promise<VodSource>;
  detachSource(vodSourceId: string): Promise<void>;
  recomputeRating(id: string): Promise<void>;
  recomputeHot(id: string): Promise<void>;
}
```

### 11.2 8 个域的 Repository 清单

| Repository | 主要方法 |
|-----------|---------|
| `VodRepository` | 见 §11.1 |
| `CollectorRepository` | listEnabled / byId / updateHealth / cool / uncool / recordRun |
| `CollectJobRepository` | enqueue / start / finish / fail / latestByCollector / pending |
| `ParserRepository` | listEnabled / recordSuccess / recordFailure / healthCheck |
| `UserRepository` | byId / byEmail / create / update / ban / softDelete / setRole |
| `RoleRepository` + `PermissionRepository` | listAll / byId / addPermission / removePermission |
| `SubscriptionRepository` | currentByUser / create / cancel / expire / extend |
| `OrderRepository` + `PaymentRepository` + `RefundRepository` | create / pay / refund / list |
| `RedeemCodeRepository` | generate / redeem / revoke / listByBatch |
| `WatchHistoryRepository` | upsertProgress / listRecent / removeByUser |
| `FavoriteRepository` + `RatingRepository` + `PlaylistRepository` + `FollowRepository` | 标准 CRUD + 列表 |
| `CommentRepository` + `DanmakuRepository` | listByVod / create / hide / softDelete / pendingForReview |
| `ReportRepository` | create / pending / resolve |
| `DanmakuFilterRepository` | listEnabled / addFilter / removeFilter（含 publish "filter:reload"） |
| `AdRepository` | listSlots / pickCreative / recordImpression |
| `SettingRepository` | get / set / list / publish "setting:reload" |
| `FriendLinkRepository` + `SeoOverrideRepository` | 标准 CRUD |
| `FeedRepository` | listByUser / fanout / markRead |
| `AuditLogRepository` | log（中间件用） / search |
| `CategoryRepository` + `TagRepository` + `RegionRepository` + `PersonRepository` + `CreditRepository` | 标准 CRUD + 树形 / 多对多操作 |

### 11.3 通用类型

```typescript
// packages/shared/src/contracts/repository/common.ts
export interface PaginationParams {
  page?: number;       // 1-based
  pageSize?: number;   // default 20
  cursor?: string;     // cursor pagination 备选
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  nextCursor?: string;
}

export interface SortParams<TField extends string = string> {
  sortBy?: TField;
  sortDir?: 'asc' | 'desc';
}
```

---

## 12. 迁移策略

### 12.1 初始 schema 创建

```bash
# packages/db/
pnpm prisma migrate dev --name init     # 首次创建（开发期）
pnpm prisma migrate deploy              # 生产部署
pnpm prisma generate                    # 生成 client
```

### 12.2 后续向前兼容规则

实施期需遵守的迁移纪律：

1. **不允许删除生产环境的字段** — 改名等价于删除 + 新增,先 add 再 deprecate 再 drop（跨多个 release）
2. **新字段必须可空或有 default** — 避免 backfill 卡住
3. **删除 enum 值需 2 步** — 先在代码停止写入新值,等所有现有行迁移走,再 drop value
4. **改外键约束需 0 downtime 迁移** — 加新约束时 `NOT VALID`,数据迁移完后 `VALIDATE CONSTRAINT`
5. **重命名表 / 字段** — 走 view 别名兼容期 → 多 release 后 drop view

### 12.3 测试容器

`packages/db` 的 Repository 单测用 [Testcontainers](https://node.testcontainers.org/) 起一次性 Postgres：

```typescript
import { PostgreSqlContainer } from '@testcontainers/postgresql';

beforeAll(async () => {
  const container = await new PostgreSqlContainer('postgres:16-alpine').start();
  process.env.DATABASE_URL = container.getConnectionUri();
  await execa('pnpm', ['prisma', 'migrate', 'deploy']);
});
```

每个测试套件独立一个容器,跑完销毁,无 schema 漂移风险。

---

## 13. Seed 规约

`packages/db/src/seed.ts` 在 dev 启动 / 重置 DB 时跑一次,内容：

| 域 | 数据 |
|----|------|
| Role | super / ops / editor / auditor / user 5 条 |
| Permission | 25+ 条（见 §4.3） |
| RolePermission | 5 角色 × 各自权限的笛卡尔关联 |
| Plan | FREE / MONTHLY / QUARTERLY / YEARLY / LIFETIME 5 条（价格、特性见 spec §7.2） |
| Category | 一级分类 12 条（电影 / 剧集 / 综艺 / 动漫 / 纪录片各类 + 分类下的代表性二级 5 条） |
| Region | 12 条（CN / HK / TW / US / JP / KR / UK / FR / IN / TH / 其他 / 全球） |
| AdSlot | 6 条内置位 |
| Setting | 全部 key 的默认值 |
| User | 1 个 super 账户 `admin@nebula.local`,seed 时打印验证码到 console |
| DanmakuFilter | 50 条基础敏感词（运营再补） |
| Vod | 5-10 部 demo 影片（用 mock JSON 构造,带海报/简介/3 个线路/演员） |
| Tag | 20 条常见标签 |

Seed 必须**幂等**：用 upsert,重复跑不爆。

---

## 14. 决策记录（本文档新增,补充 spec）

| # | 决策 | 理由 |
|---|------|------|
| DM-1 | 主键全用 cuid() | sharding-ready / 时间有序 / URL 安全 |
| DM-2 | 8 聚合域 + Repository 抽象 | 业务代码不直接 prisma,抽象保证迁移 |
| DM-3 | 软删仅限 User / Vod / Comment / Danmaku | 其他实体直删,简化生命周期 |
| DM-4 | 评分混合（站内 0.7 + 外部源 0.3） | 兼顾真实性与冷启动 |
| DM-5 | Plan.features 用 JSON | schema-evolving 字段,后台动态加特性不动 schema |
| DM-6 | Webhook 入账走 prisma.$transaction | 防 webhook 重发导致重复入账 |
| DM-7 | 卡密只存 codeHash | 落库不可逆,导出 CSV 后无法二次明文导出 |
| DM-8 | Feed 写时扩散（万粉以下） | 简单实现,中型规模足够 |
| DM-9 | AdImpression 90 天 PG → ClickHouse | 保留迁移路径,MVP 不上 ClickHouse |
| DM-10 | 全部时间 UTC + Decimal(10,2) 金额 | 统一标准 |

---

## 15. 待办清单（实施 P2 时勾选）

- [ ] `packages/db/prisma/schema.prisma` 落地全部 model（约 30 个）
- [ ] `pnpm prisma migrate dev --name init` 首次迁移成功
- [ ] `pnpm prisma generate` 生成 client
- [ ] `packages/shared/src/contracts/repository/*.ts` 写完所有接口
- [ ] `packages/db/src/repository/*.ts` 实现所有接口
- [ ] `packages/db/src/seed.ts` 实现 §13 全部种子数据
- [ ] Testcontainers 单测覆盖每个 Repository 的核心方法
- [ ] `pnpm db:studio` 能打开所有表无错误
- [ ] CI 跑通（不需要真 DB,只需 typecheck / lint / build）
- [ ] 回写 `docs/07-implementation-plan.md` 进度表

---

> **审阅指南**：你重点看 §1（影视核心字段是否合心意）/ §4（RBAC 是否覆盖你想的角色）/ §5（会员/支付字段是否漏了什么）/ §11（Repository 接口设计是否合理）。其他都是工程细节,改动空间小。

