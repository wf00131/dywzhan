---
name: project-anchor
description: Nebula Cinema 项目北极星文档 — 长上下文中的不漂移锚点。每个环节完成后必须回写，关键节点强制重读。
version: 0.7
last_updated: 2026-05-27
---

# 🌌 Nebula Cinema · 项目锚点（North Star）

> **本文档作用**：在长对话中作为唯一权威来源（Single Source of Truth）。
> 任何时候出现"上下文漂移、记忆模糊、风格不一致"，先重读本文件再继续工作。

---

## 1. 项目一句话定义

**Nebula Cinema** 是一个以「太空」为美学主题的在线观影站点，
功能对标苹果 CMS（MacCMS V10），强调**强交互、视觉冲击、可对接第三方采集站和播放器解析池**。

## 2. 核心需求清单（来自用户原话）

| # | 需求 | 状态 |
|---|------|------|
| R1 | 整体主题以太空为主（深空 / 星云 / 玻璃态 / 极光） | 设计已锁定 |
| R2 | 交互性强（视差、悬浮预览、极光导航、命令面板） | 设计已锁定 |
| R3 | 美观（OLED dark + glassmorphism + Orbitron 显示字） | 设计已锁定 |
| R4 | 功能多（首页、分类、详情、播放、搜索、用户中心、后台） | 待头脑风暴 |
| R5 | 可对接第三方采集站（类苹果 CMS V10 JSON/XML 接口） | 待头脑风暴 |
| R6 | 可对接播放器与解析接口（Artplayer/DPlayer + 嗅探池） | 待头脑风暴 |
| R7 | 前端使用 ui-ux-pro-max 设计技能（已完成） | ✅ |
| R8 | 设计后使用 brainstorming 技能（进行中） | ⏳ |

## 3. 技术栈锁定（来自前端设计阶段）

```
Next.js 14 (App Router, RSC)
├─ Tailwind CSS 3.4 + 自定义 token
├─ shadcn/ui
├─ framer-motion
├─ @tanstack/react-query
├─ zustand
├─ Artplayer + hls.js + flv.js
├─ next-themes
├─ lucide-react（统一 SVG 图标，零 emoji）
└─ NextAuth.js
```

后端 / 数据栈待头脑风暴最终拍板，候选：
- Next.js Route Handlers (BFF) + Prisma + PostgreSQL/MySQL
- Redis (缓存 + 队列)
- Meilisearch / Typesense（全文搜索）
- BullMQ / node-cron（定时采集任务）
- MinIO / 对象存储（缩略图、字幕缓存）

## 4. 风格 / 配色 / 字体（不可漂移）

- **底色**：`--bg-void:#000000` / `--bg-deep:#07091B` / `--bg-nebula:#0F0F23`
- **玻璃**：`backdrop-filter: blur(18px)` + 1px 内发光描边
- **主色**：星轨紫 #4F46E5 / 等离子青 #06B6D4 / 极光紫 #A78BFA
- **CTA**：超新星红 #E11D48 → 极光紫 #A78BFA 渐变
- **字体**：Orbitron（显示）/ Space Grotesk（副标题）/ Exo 2（正文）/ Share Tech Mono（HUD）
- **图标**：lucide-react，禁用 emoji

## 5. 防漂移规则（Anti-Drift Rules）

工作时如发现以下情况之一，必须**立刻回读本文件 + 对应阶段文档**：

- 写代码超过 30 分钟没看锚点
- 用户提出新需求，且新需求可能影响已有决策
- 出现"我记得之前定的是..."这种凭记忆判断
- 准备引入新技术 / 新依赖 / 新颜色 / 新字体
- 跨文档引用已有结论（例如代码引用设计 token）

## 6. 文档矩阵（按生命周期）

| 文件 | 阶段 | 状态 |
|------|------|------|
| [PROJECT_ANCHOR.md](PROJECT_ANCHOR.md) | 全程 | ✅ |
| [01-frontend-design.md](01-frontend-design.md) | 设计 | ✅ |
| [02-brainstorm-workbook.md](02-brainstorm-workbook.md) | 头脑风暴 | ✅ 流程全完 |
| [03-spec.md](03-spec.md) | 头脑风暴产出（设计规格书） | ✅ 用户审阅通过 |
| 04-data-model.md | 数据建模（spec §2.2 摘要 → 完整版） | ✅ P2 产出 |
| [05-collector-integration.md](05-collector-integration.md) | 采集站对接方案（spec §5 摘要 → 完整版） | ✅ P5 产出 |
| 06-player-integration.md | 播放器/解析对接方案（spec §6 摘要 → 完整版） | ⏳ P7 阶段产出 |
| [07-implementation-plan.md](07-implementation-plan.md) | 实施计划（P1-P15 + 6 批次） | ✅ |

## 7. 当前进度指针

> **此处随每次推进更新**

- 阶段：**P1 + P2 + P3 + P4 + P5（含 P5.7）+ P6 完成**（dywzhan + 数据层 + 共享契约层 + 采集子系统 + Auth/RBAC + 真实数据 + 前台基础页面）
- GitHub: https://github.com/wf00131/dywzhan
- Vercel Production: https://dywzhan.vercel.app
- DB: PostgreSQL 16 + 47 表 + Repository 抽象 + seed（5 角色 + 30 权限）+ **175 Vod / 5018 VodEpisode 真实数据**（全部 needParse=false 直链 m3u8）
- Contracts: 10 个 API Zod schema + 错误层级 + 60+ 错误码 + 4 个 utils（fingerprint/hmac/slug/time）
- 采集子系统：JsonV10Adapter + BullMQ 三队列（collect/merge/thumbnail）+ 6 cron + /admin/collect 面板 + SSE 日志 + onboard-collector / enqueue-job 一次性脚本
- 真实站接入：红牛资源 hnm3u8 直链（id=hongniu-hnm3u8, weight=80, enabled=true）；1h + 24h INCREMENTAL 全部通过；fingerprint 去重已验证（10 attached）
- Auth/RBAC：NextAuth.js v5 + PrismaAdapter + 自建 Magic Code 流（spec §7.1 原文）+ 5 个 auth 路由（/api/auth/[...nextauth] + /api/v1/auth/email/{request,verify} + /me + /signout）+ /login 页 + admin layout 守卫 + handleApi/requireAdmin/audit 服务端助手；P5 的 3 个 admin API 全部接入 RBAC + AuditLog
- 测试：shared 87 + db 25 + adapters 44 = **156 单测全绿**
- 已落定：10 项核心决策（D1-D10）+ 10 项采集决策（CO-1~CO-10）+ 完整设计规格书 + P1-P15 实施计划 + P1/P2/P3/P4/P5/P6 全部子任务
- 前台壳：(site) 路由组 + SpaceBackground（三层星空，尊重 reduced-motion）+ AuroraNav（floating glass + 极光顶光 + scroll 渐显）+ Footer
- UI 组件：packages/ui 5 件（GlassCard/GlowButton/RatingStar/FilterChip/SkeletonPoster）+ cn util；apps/web 6 件（MovieCard/MovieRail/HeroCarousel/BackdropHero/SourceTabs/ListFilters/Pagination）
- 三个路由：/ 首页（HeroCarousel 6s 自动轮播 + 4 横向轨道：热映/热度榜 Top10/高分/动漫）/ /list/[type] SSG（6 类 movie/series/anime/variety/doc/short + 地区/年份/排序 chips + 分页）/ /vod/[slug] ISR（BackdropHero + 选源 Tabs + 集数网格 + Movie/TVSeries JSON-LD）
- BFF 读 API：/api/v1/list / /api/v1/vod/[slug] / .../sources / .../episodes（4 个，全部 0 B 客户端 bundle）
- Bundle：首页 113 kB / 列表 111 kB / 详情 111 kB（spec §3.5 红线 220 kB，富余近 50%）
- 测试：shared 87 + db 25 + adapters 44 = **156 单测全绿**
- 下一步：P7（播放器 + 解析池）/ P9（后台 8 模块 UI）/ P12（SEO sitemap）等并行
- 待用户确认事项：
  - P4 整改记录：曾擅自走过"纯自建 session"路线（违反 spec §7.1 NextAuth.js + 防漂移规则），用户当场叫停，已回退并按 spec 原文接 NextAuth.js v5
  - 第二个红牛 URL（默认双线路 hnyun+hnm3u8 短路径版）暂未接入：episode URL 是 needParse=true 短路径，需要 P7 解析池才能播；保留为未来扩展点
  - P6 范围决策：星图轨道（行星轨道布局分类星图）+ 视频预览（hover 卡片静默播放）+ 命令面板 ⌘K + 搜索页 + /play 都按用户指示推迟到 P7/P9
