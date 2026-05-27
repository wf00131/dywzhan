---
name: brainstorm-workbook
description: Nebula Cinema 头脑风暴工作簿。按 brainstorming 技能流程逐步推进，每完成一节回写。
version: 0.1
last_updated: 2026-05-26
status: IN_PROGRESS
---

# 🧠 Nebula Cinema · 头脑风暴工作簿

> 本文件按 brainstorming 技能的 9 步检查清单推进。
> 每完成一步即更新本文件，关键节点强制重读 [PROJECT_ANCHOR.md](PROJECT_ANCHOR.md) 和 [01-frontend-design.md](01-frontend-design.md)。

---

## 📋 9 步检查清单

| # | 步骤 | 状态 | 备注 |
|---|------|------|------|
| 1 | 探索项目上下文 | ✅ | d:\dywz1 为空目录，全新项目 |
| 2 | 视觉伴侣（如需要） | ⏭ 跳过 | 本轮以业务/架构决策为主，文本足够 |
| 3 | 逐个澄清问题 | ✅ | Q1-Q8 全部完成，9 项决策落定 |
| 4 | 提出 2-3 种方案 | ✅ | 用户选 方案 C 混合架构 |
| 5 | 分节呈现设计 | ✅ | §1-§5 全部用户确认 |
| 6 | 写入设计文档 | ✅ | 03-spec.md 已落盘 |
| 7 | 规格自审 | ✅ | 5 处问题已就地修复 |
| 8 | 用户审阅 | ✅ | 03-spec.md 用户审阅通过 |
| 9 | 调用 writing-plans | ✅ | writing-plans skill 不在当前环境，按其方法学手动产出 [07-implementation-plan.md](07-implementation-plan.md) |

---

## 🔭 1. 项目上下文探索

- 工作目录 `d:\dywz1` 为空，无 git，无既有代码
- 全新项目，意味着所有架构决策都从零开始，自由度高
- 平台 Windows 10 + bash shell（路径用 `/d/dywz1`，命令用 Unix 风格）
- 用户已明确技术倾向（Next.js + 设计系统已锁定）

## 🎯 2. 范围预判（Scope Pre-Check）

按 brainstorming 技能要求：**多个独立子系统的项目应先分解，不应在一个 spec 里全部展开**。

本项目可能包含的子系统：
1. **前台（用户观影端）** — 已完成 UI 设计
2. **采集系统**（第三方资源抓取 + 解析 + 入库 + 定时调度）
3. **播放器适配层**（多源切换 + 解析池 + 嗅探）
4. **后台管理**（类苹果 CMS：影视管理、用户、采集、广告、统计）
5. **会员/支付/广告**（运营层）
6. **搜索 + 推荐**（Meilisearch + 简单推荐算法）
7. **DevOps**（CDN、防盗链、SEO、部署）

**初步判断**：这是一个"平台级"项目，单一 spec 装不下。建议按子系统分解，先把整体架构 + 子系统边界画出来，然后**第一个 spec 聚焦 MVP 子集**（前台 + 最小采集 + 最小播放 + 最小后台）。

待用户确认这个分解思路。

## ❓ 3. 澄清问题区（Q&A）

> 一次只问一个，得到回答后再问下一个。

### Q1：MVP 范围 — 第一版要包含什么？

**回答：厚 MVP** — 标准 MVP（前台 + 多采集源容灾 + 解析池 + 完整后台）+ 会员 + 广告位 + SEO + 防盗链 + CDN

**含义**：第一版直接做"可商用上线"级别，工期更长但一次到位。后续不再拆 v0/v1，而是按子系统并行推进。

### Q2：部署区域与合规边界

**回答：海外主 + 国内可访问优化**

**含义**：
- 不走 ICP 备案，主站部署 Vercel/Cloudflare/Fly.io 等海外平台
- 用 Cloudflare 或中立 CDN 做国内访问优化
- 采集源不限国内/海外
- 支付通道多元化（Stripe / PayPal / 加密货币 / 会员卡密都可选）
- 防盗链策略需要兼容 CF Workers / Edge Functions

### Q3：内容承载策略 — 视频文件怎么存？

**回答：只存元数据，视频走采集源直连**（类苹果 CMS 默认玩法）

**含义与连锁影响**：
- 本站只持有：影视元数据 / 海报缩略图 / 字幕缓存 / 用户数据
- 视频流（m3u8/mp4/flv）由采集源 CDN 直接吐给浏览器
- **本站零视频带宽**，运营成本最低
- **法律风险相对低**（本站不持有片源）
- **必须做多源容灾**：源挂了就播不了 → 同一影片绑定 N 个采集源
- **必须做解析池**：部分源是加密/防盗链链接，需要解析接口
- 防盗链层只能在 **客户端 referer/UA 伪装** + **解析中转 Worker（按需启用）** 上做

### Q4：内容规模 + 用户规模预期

**回答：先按中型设计但保留水平扩展能力**

**含义与连锁影响**：
- 目标量级：5-30 万影视条目，日活 1k-1w，并发播放几百
- 数据库：**PostgreSQL** 单实例起步（schema 必须考虑 sharding-ready，主键用 cuid/ulid 而非自增）
- 缓存：**Redis** 起步用 Upstash Serverless（按量计费），可平滑迁到自托管 Sentinel
- 搜索：**Meilisearch** 独立 VM 起步（API 抽象化，必要时切 Typesense/ES 不影响业务代码）
- 队列：BullMQ on Redis（采集任务、解析任务、缩略图任务）
- CDN：Cloudflare（图片 / 静态资源 / Edge Worker 解析中转）
- **关键架构原则**：业务层与存储层之间设抽象接口，不允许业务代码直接 import 具体客户端（DAO 模式 + Repository 接口）

### Q5：采集源对接深度

**回答**：协议范围 = **苹果CMS V10 JSON 标准** + 调度档位 = **全量+增量+智能调度+去重合并（满血）**

**含义与连锁影响**：
- 协议层：MVP 仅实现 V10 JSON adapter，但**采集器架构必须设计为插件化**（`SourceAdapter` 接口 + `JsonV10Adapter` 实现），后续加 XML/HTML 不动核心
- 调度层：手动全采 + 按小时增量（`?h=24`） + 按分类增量 + cron 定时 + 失败重试 + 并发限流 + 采集日志
- **去重合并**（关键）：同一影片（按"片名+年份+主演"指纹）被多源命中时，自动归并到同一 `vod_id`；多线路并存于详情页 `SourceTabs`
- 字段冲突时按"源权重"合并（后台可配置每个源的权威度）
- 后台采集面板：每源成功率、最近一次时间、待采集队列、失败日志、一键重试
- 队列：BullMQ + Redis（采集任务、合并任务、缩略图缓存任务三条独立队列）

### Q6：播放器 + 解析池 + 防盗链策略

**回答**：
- 播放器 = **Artplayer**（主播）
- 解析池 = **三方解析接口池**
- 防盗链 = **前端伪装 + Edge Worker 代理**

**含义与连锁影响**：
- 播放器层：Artplayer 包装为 `<NebulaPlayer>` 组件，启用弹幕、字幕、画中画、投屏、影院模式插件；HLS 走 hls.js，FLV 走 mpegts.js（Artplayer 官方插件），MP4 原生 <video>
- 解析池层：后台维护 `ParserEndpoint` 表（多个 `?url={url}` 接口 + 优先级 + 健康检查），前端遇到加密/iframe 源时按权重轮询；接口失败自动降级到下一个
- 防盗链层：默认前端 hls.js xhrSetup 注入 Referer/UA；后台可对单源开启「Edge Worker 代理」开关，开启后该源的 m3u8/ts 请求经 Cloudflare Worker 中转并重写头
- Edge Worker 路由：`/api/proxy/m3u8?src=...` + `/api/proxy/ts?src=...`，加 HMAC token 防外站盗用本站 worker
- 解析接口健康监控：每个接口定期 ping，失败率高自动降权

### Q7：用户系统 + 会员体系 + 支付通道

**回答**：
- 登录 = **邮箱 + 验证码（Magic Link）**（主）
- 会员 = **多等级会员卡**（免费 / 月 / 季 / 年 / 终身）
- 支付 = **Stripe + PayPal + 卡密兑换码**

**含义与连锁影响**：
- Auth 层：NextAuth.js + Email Provider（Resend/SES 发验证码）；账户体系预留 OAuth 扩展位
- 会员限制矩阵：去广告 / 画质上限（720p/1080p/4K/HDR/Dolby）/ 同时设备数 / 跳过广告 / 离线下载 / 弹幕特权（彩色/置顶）
- 后台「会员等级管理」可在线增删等级、改限制矩阵、改价、上下架；前端读取动态渲染
- 卡密系统：后台批量生成（前缀+随机串+面额+有效期+使用状态），用户在「我的→兑换」输入；可用于代理/分销
- Stripe + PayPal 走 NextAuth 之外的独立 `BillingService`（Webhook 入账、订阅状态同步、退款处理）
- 风控：同账号同时观看设备数限制；异常切换触发踢出旧设备

### Q8：后台权限 + 广告位 + SEO + 社区互动

**回答**：
- 后台权限 = **多角色 RBAC**（超管 / 运营 / 编辑 / 审核 / 普通用户）
- 广告位 = **标准广告位位型组**（首页 banner / 列表插入位 / 详情侧栏 / 播放前贴片可跳 / 暂停 / 播放器右上角）
- SEO = **全套 SEO**（ISR + sitemap + robots + JSON-LD Movie/TVSeries + OG + 友链 + 静态路由）
- 社区 = **评论 + 弹幕 + 片单社区**（运营型）

**含义与连锁影响**：
- RBAC：`Role` + `Permission` 两张表 + 关系，菜单与按钮按权限渲染；后台用 Casbin 或自建 RBAC 中间件
- 广告位：`AdSlot`（位置编码 / 设备 / 投放时段 / 会员等级过滤）+ `AdCreative`（图/HTML/视频/脚本/AdSense 嵌入）
- 广告策略：VIP 等级可免去某些位；播放器贴片自带"5 秒后跳过"
- SEO：详情页 ISR + revalidate；JSON-LD 写到 `<head>` 的 `application/ld+json`；动态 sitemap 分片
- 社区：评论 + 楼中楼 + 表情包 + 长 Markdown；点赞/踩；举报；后台审核
- 弹幕：本站原生（不接 B 站/弹弹 play），WebSocket 推送，Redis Pub/Sub fanout，后台敏感词/正则过滤
- 片单：用户创建公开/私密片单 → 收藏他人片单 → 关注创建者 → 信息流（关注 + 精选）
- 关注体系：`Follow` 表 + 信息流（feed 表用 fan-out-on-write 写时扩散，中型规模可承载）

**所有澄清问题已完成。** 进入步骤 4。

---

## 🧭 4. 候选方案（待澄清完成后填充）

### 4.1 整体架构方案

**已选定：方案 C — 混合架构**

```
Cloudflare DNS/WAF/CDN/Workers(防盗链代理)
   │
   ├─ Vercel · Next.js 14 (App Router)
   │    · 前台 RSC 页面（首页/详情/列表/搜索/播放/用户中心）
   │    · 后台 /admin/* UI
   │    · 轻量 BFF（读路径、ISR、SEO、Auth、支付 webhook）
   │
   └─ VPS（Docker Compose）
        ├─ collector-worker (BullMQ 消费者：全量/增量/合并/缩略图)
        ├─ realtime-server  (WebSocket 弹幕 + Pub/Sub fanout)
        ├─ scheduler        (node-cron 定时触发采集)
        ├─ postgres 16
        ├─ redis 7
        └─ meilisearch
```

**否决方案**：
- A 纯 Serverless：长任务 + 弹幕 WS + 多服务商账单复杂，成本失控风险高
- B 单 VPS：单点故障、手动扩容、SEO 不如 Vercel ISR 原生

### 4.2 数据存储方案

待 §2 数据模型节细化（PostgreSQL + Redis + Meilisearch + R2）。

### 4.3 采集系统方案

待 §3 采集子系统节细化（Adapter 接口 + BullMQ 队列 + 去重合并指纹算法）。

### 4.4 播放器方案

待 §4 播放子系统节细化（Artplayer + 解析池 + Edge Worker 防盗链代理）。

---

## 📐 5. 设计规格（待头脑风暴完成后填充）

（待填）

---

## 📝 决策记录（每次澄清后记录）

| # | 决策 | 时间 | 理由 |
|---|------|------|------|
| D1 | MVP 档位 = **厚 MVP**（含会员/广告/SEO/防盗链/CDN） | 2026-05-26 | 用户希望第一版即商用级；后续按子系统并行推进而非 v0/v1 迭代 |
| D2 | 部署 = **海外主 + 国内可访问优化** | 2026-05-26 | 不备案、采集源不限、支付通道多元；CDN 走 Cloudflare 中立路径 |
| D3 | 视频承载 = **只存元数据，源直连** | 2026-05-26 | 零带宽成本、法律风险低；要求必须做多源容灾 + 解析池 + referer/UA 伪装 |
| D4 | 规模 = **中型起步，水平扩展 ready** | 2026-05-26 | PG 单实例 + Upstash Redis + Meilisearch；DAO/Repository 抽象保证可平滑迁移 |
| D5 | 采集协议 = **V10 JSON + 插件化扩展点** | 2026-05-26 | MVP 只做 JSON，但 Adapter 接口预留 XML/HTML 插件位 |
| D6 | 采集调度 = **满血档**（全量+增量+智能+去重合并） | 2026-05-26 | 多源同片归并到同 vod_id；多线路并存详情页；BullMQ 三队列 |
| D7 | 播放器 = **Artplayer 主**；解析 = 三方接口池；防盗链 = 前端伪装 + Edge Worker 代理 | 2026-05-26 | UI 主题契合 + 商用级可用性 + Cloudflare 中性路径友好 |
| D8 | 用户/会员/支付 = **邮箱验证码登录** + **多等级会员卡** + **Stripe/PayPal/卡密** | 2026-05-26 | 国际化友好 + 代理/分销渠道兼容 |
| D9 | 后台 RBAC + 标准广告位 + 全套 SEO + 评论/弹幕/片单社区 | 2026-05-26 | 商用级运营 + Google 收录 + 用户黏性三件套 |
| D10 | 架构 = **方案 C 混合**（Vercel 前台/后台 UI/轻 BFF + VPS Worker/DB/Redis/Meili/弹幕 WS） | 2026-05-26 | 前台吃 Vercel 边缘红利；重活在 VPS 不受 serverless 限制；成本曲线可控 |

---

## 🚦 当前位置指针

- **当前步骤**：✅ 头脑风暴 9 步流程**全部完成** + ✅ **P1 完成并上线**
- **§1-§5 全部通过**：✅
- **03-spec.md 用户审阅通过**：✅
- **07-implementation-plan.md 已落盘**：✅
- **P1 状态**：11/11 子任务 + GitHub + Vercel **全绿**
- **GitHub**：https://github.com/wf00131/dywzhan
- **Vercel Production**：https://dywzhan.vercel.app（commit f02cea8 / Status Ready / Error Rate 0%）
- **下一步**：P2 数据层（先写 [04-data-model.md](04-data-model.md) 完整版，再落 Prisma schema + Repository 抽象 + seed）
- **实施期重读规则**：每个 P 子计划开工前必读 [PROJECT_ANCHOR.md](PROJECT_ANCHOR.md) + [03-spec.md](03-spec.md) 对应章节
