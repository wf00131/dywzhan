---
name: collector-integration
description: Nebula Cinema 采集子系统完整规格。基于 03-spec.md §5 与 04-data-model.md §3 的实施级展开。是 P5 实施的唯一权威来源。
version: 1.0
last_updated: 2026-05-27
status: PENDING_REVIEW
---

# 🛰️ Nebula Cinema · 采集子系统完整规格

> 本文是 [03-spec.md](03-spec.md) §5 和 [04-data-model.md](04-data-model.md) §3 的实施级展开,作为 P5 落地（Adapter / Worker / Scheduler / 后台面板）的唯一输入。
> 任何与本文不一致的实现 → 必须先修本文,再改代码。

---

## 0. 子系统边界

### 0.1 责任范围

采集子系统**只**做这些事：

1. **拉取**：按调度从第三方资源站获取 Vod 元数据（含播放线路）
2. **归一**：把站方原始字段映射成 Nebula Vod 模型（通过 `SourceAdapter`）
3. **去重**：用 fingerprint 把多源同片归并到同一 Vod
4. **入库**：UPSERT Vod / VodSource / VodEpisode；命中 fingerprint 时附加 source 而非新建
5. **缓存**：把外部海报缓存到 R2（避免 hotlinking + 站方挂掉时仍可显示）
6. **健康**：周期 ping 各源 + 解析池；失败累计 → 自动冷却 + 告警
7. **审计**：每次 job 写 `CollectJob` + `CollectLog`，后台可追溯

**不**做这些（其他子系统的事）：

- 视频流转码 / 切片（D3 决策：视频不本站托管）
- 实时解析（播放时由 ParserPool 在 §播放子系统按需调用）
- 用户行为埋点（用户中心子系统）
- 搜索索引重建（Meilisearch 子系统订阅 Vod 变更事件）

### 0.2 跨进程边界

```
┌──── Vercel ────┐                  ┌──── VPS ──────────────────────┐
│ 后台 UI        │                  │  apps/scheduler               │
│ /admin/collect │  →─ enqueue ──→  │   ├─ cron jobs (6 schedules)  │
│ /api/v1/admin/ │     queue:collect│   └─ writes to BullMQ Redis    │
│   collectors/  │                  │                                │
│   :id/run      │                  │  apps/collector × N            │
└────────────────┘                  │   ├─ collect-worker            │
                                    │   ├─ merge-worker              │
                                    │   └─ thumb-worker              │
                                    │           │                    │
                                    │           ▼                    │
                                    │   Postgres (Repository)        │
                                    │   Redis  (Pub/Sub events)      │
                                    │   R2     (poster cache)        │
                                    │   Meili  (index update)        │
                                    └────────────────────────────────┘
```

**边界规则**：
- BFF 永远不直接执行采集——只往 BullMQ 入队，立刻返回 `jobId`
- 采集 worker 永远不直接调用 Vercel——只读 DB / Redis / Meili
- 后台 UI 实时日志走 BFF 的 SSE，BFF 内部 SUBSCRIBE Redis 频道，worker PUBLISH 日志事件

---

## 1. SourceAdapter 接口

### 1.1 接口定义

```typescript
// packages/adapters/source/types.ts

import type { CollectProtocol } from '@prisma/client';

export interface SourceAdapter {
  protocol: CollectProtocol;

  /** 拉取分类列表 — 首次接入采集站时调用，用于建 CategoryMap。 */
  fetchCategories(ctx: AdapterCtx): Promise<RawCategory[]>;

  /** 拉取列表 — 支持分页 + 增量参数。这是采集的核心方法。 */
  fetchList(params: ListParams, ctx: AdapterCtx): Promise<RawListPage>;

  /**
   * 拉取详情 — 按需。MVP 的 V10 JSON 实现把详情合并到 fetchList(`ac=detail`)，
   * 故本方法返回空数组；为非 V10 协议预留。
   */
  fetchDetail(ids: string[], ctx: AdapterCtx): Promise<RawVod[]>;

  /** 健康检查 — scheduler 每 10 分钟调用，更新 Collector.successRate。 */
  healthCheck(ctx: AdapterCtx): Promise<HealthReport>;
}

export interface AdapterCtx {
  apiUrl: string;
  referer?: string;
  userAgent?: string;
  timeoutMs: number;
  /** 注入便于测试 mock；生产用 globalThis.fetch。 */
  fetcher: typeof fetch;
  /** AbortSignal — 上层控制中断（如 job 被 cancel）。 */
  signal?: AbortSignal;
}

export interface ListParams {
  /** 增量小时数（V10：?h=24）。和 typeId 互斥。 */
  hours?: number;
  /** 源站分类 ID（V10：?t=1）。 */
  typeId?: string;
  /** 1-based 页码（V10：?pg=1）。 */
  page?: number;
  /** 每页条数（V10 默认 30，大多源站 ≤ 50 才稳）。 */
  pageSize?: number;
}

export interface RawListPage {
  page: number;
  pageCount: number;
  total: number;
  items: RawVod[];
}

export interface RawVod {
  /** 源站原始 ID，写入 VodSource.sourceCode。 */
  sourceId: string;
  title: string;
  titleAlt?: string;
  year?: number;
  region?: string;
  language?: string;
  director?: string;
  cast?: string;
  intro?: string;
  poster?: string;
  duration?: number; // minutes
  rating?: number;
  /** 源站原始类型字符串（"动作片"），用于 CategoryMap 查询。 */
  sourceTypeName: string;
  sourceTypeId: string;
  /** 集数据；见 RawEpisode。 */
  episodes: RawEpisode[];
  /** 多线路：每个线路就是一组 episodes；外层结构 `linesEpisodes` 表达。 */
  lines: RawSourceLine[];
  /** 原始 payload，供 debug 与未来字段扩展。 */
  raw: unknown;
}

export interface RawSourceLine {
  /** 线路名（V10 vod_play_from 之一），写入 VodSource.qualityTag。 */
  name: string;
  episodes: RawEpisode[];
}

export interface RawEpisode {
  index: number;       // 1-based
  title?: string;      // "第1集" / "序章"
  url: string;
  /** 解析池前置判定：URL 是 iframe / 加密 → true。 */
  needParse?: boolean;
}

export interface RawCategory {
  sourceTypeId: string;
  sourceTypeName: string;
  parentId?: string;
}

export interface HealthReport {
  ok: boolean;
  latencyMs: number;
  /** 错误信息（仅失败时）。脱敏 — 不含敏感 query。 */
  error?: string;
  /** 统计信息（可选）。 */
  totalReported?: number;
}
```

### 1.2 协议扩展点

**MVP 仅实现 `JsonV10Adapter`**。后续协议扩展时仅需：

1. 新建 `packages/adapters/source/<name>.ts` 实现 `SourceAdapter`
2. 在 `packages/adapters/source/index.ts` 注册到 `protocolRegistry`
3. 数据库的 `CollectProtocol` enum 加新值（迁移：仅 add，不 remove）
4. 业务代码零改动

```typescript
// packages/adapters/source/index.ts
import { JsonV10Adapter } from './v10-json.js';
// import { XmlV10Adapter } from './v10-xml.js';        // future
// import { CustomHtmlAdapter } from './custom-html.js'; // future

export const protocolRegistry: Record<CollectProtocol, () => SourceAdapter> = {
  V10_JSON: () => new JsonV10Adapter(),
  // V10_XML: () => new XmlV10Adapter(),
  // CUSTOM:  () => new CustomHtmlAdapter(),
};
```

---

## 2. V10 JSON 协议规约

### 2.1 接口契约（来自苹果 CMS V10 公开规范）

资源站暴露一个 HTTP GET 接口，URL 形如：

```
https://example.com/api.php/provide/vod/?ac=detail&h=24&t=1&pg=1
```

**关键 query 参数**：

| 参数 | 必填 | 含义 |
|------|------|------|
| `ac` | 是 | `list` = 仅元数据；`detail` = 含播放地址（**采集都用 detail**） |
| `h` | 否 | 增量小时数（如 24 = 取最近 24 小时变更） |
| `t` | 否 | 分类 ID |
| `pg` | 否 | 页码，1-based |
| `pagesize` | 否 | 每页条数（部分站不支持） |
| `wd` | 否 | 关键词搜索（采集器不用） |
| `ids` | 否 | 按 vod_id 列表精确拉（用于"补采漏掉的几条"） |

**响应 JSON 结构**（V10 detail 模式）：

```jsonc
{
  "code": 1,                    // 1=ok 其它=error
  "msg": "数据列表",
  "page": 1,
  "pagecount": 100,
  "limit": "30",                // 字符串！需要 Number 转换
  "total": 3000,
  "list": [
    {
      "vod_id": 12345,          // 数字或字符串，需归一为字符串
      "type_id": 1,
      "type_name": "动作片",
      "vod_name": "黑客帝国",
      "vod_sub": "Matrix",      // 副名 / 原名
      "vod_en": "the-matrix",   // 拼音（可能为空）
      "vod_pic": "https://example.com/p.jpg",
      "vod_blurb": "短简介",     // ≤120 字
      "vod_remarks": "HD",      // 状态标注：HD / 完结 / 第N集 / 抢先版
      "vod_year": "1999",       // 字符串，需要 Number 解析
      "vod_area": "美国",
      "vod_lang": "英语",
      "vod_director": "沃卓斯基",
      "vod_actor": "基努·里维斯,劳伦斯·菲什伯恩",
      "vod_content": "<p>HTML 长简介，含标签</p>",
      "vod_play_from": "ZUIZIYUN$$$BEIWANG",  // 多线路名,$$$ 分隔
      "vod_play_url": "...",                    // 见 §2.2
      "vod_score": "8.5",
      "vod_time": "2024-01-15 12:00:00",
      "vod_total": 1,
      "vod_serial": "0",
      "vod_status": 0,
      "type_en": "action"
      // ... 30+ 字段，多数我们不用
    }
  ],
  "class": [                    // 仅 ?ac=list 或专用接口返回
    { "type_id": 1, "type_name": "动作片", "type_pid": 0 }
  ]
}
```

### 2.2 `vod_play_url` 解析规则（最易出错的点）

**整体格式**：

```
<line1_episodes> $$$ <line2_episodes> $$$ ...
```

每个 `lineN_episodes` 内部：

```
<ep1_name> $ <ep1_url> # <ep2_name> $ <ep2_url> # ...
```

**完整真实样例**（极速线路 + 备用线路）：

```
第01集$https://hls.cdn.com/01.m3u8#第02集$https://hls.cdn.com/02.m3u8$$$第01集$https://x.cdn.com/01.m3u8#第02集$https://x.cdn.com/02.m3u8
```

`vod_play_from` 与 `vod_play_url` **分组数必须一一对应**：

```
vod_play_from = "ZUIZIYUN$$$BEIWANG"           // 2 lines
vod_play_url  = "ep1$u1#ep2$u2$$$ep1$u1#ep2$u2" // 2 lines, 数量必须相同
```

**边界处理**：

| 场景 | 处理 |
|------|------|
| `vod_play_url` 为空字符串 | 整条记录 `episodes=[]` 但仍入库（占位用，后续增量可能补齐） |
| 分组数不一致（badly formatted source） | 按较短的那个截断，`CollectLog.WARN` 记录 |
| 集名缺失（`$url`，没有 `name$`） | `title=null`，前端展示 `第 N 集` |
| URL 缺失（`name$`，没有 url） | 跳过该集，`CollectLog.WARN` |
| `vod_play_url` 含 BOM / 尾部空白 | trim |
| URL 是 `https://...iframe.html?...` 或 `https://...?vid=base64` | `needParse: true` 标记 |

### 2.3 `JsonV10Adapter` 关键实现要点

```typescript
// packages/adapters/source/v10-json.ts
export class JsonV10Adapter implements SourceAdapter {
  protocol = 'V10_JSON' as const;

  async fetchList(params: ListParams, ctx: AdapterCtx): Promise<RawListPage> {
    const url = buildUrl(ctx.apiUrl, {
      ac: 'detail',
      ...(params.hours !== undefined ? { h: String(params.hours) } : {}),
      ...(params.typeId ? { t: params.typeId } : {}),
      pg: String(params.page ?? 1),
    });
    const json = await this.fetchJson(url, ctx);
    if (json.code !== 1) {
      throw new ExternalServiceError(`V10 returned code=${json.code}: ${json.msg}`);
    }
    return {
      page: Number(json.page) || 1,
      pageCount: Number(json.pagecount) || 1,
      total: Number(json.total) || 0,
      items: (json.list ?? []).map((row: V10Row) => this.mapVod(row)),
    };
  }

  // ... fetchCategories / fetchDetail / healthCheck

  private mapVod(raw: V10Row): RawVod {
    const lines = parsePlayLines(raw.vod_play_from, raw.vod_play_url);
    return {
      sourceId: String(raw.vod_id),
      title: raw.vod_name,
      titleAlt: raw.vod_sub || raw.vod_en || undefined,
      year: parseYear(raw.vod_year),
      region: raw.vod_area || undefined,
      language: raw.vod_lang || undefined,
      director: raw.vod_director || undefined,
      cast: raw.vod_actor || undefined,
      intro: stripHtml(raw.vod_blurb || raw.vod_content),
      poster: raw.vod_pic || undefined,
      rating: parseFloat(raw.vod_score) || undefined,
      sourceTypeName: raw.type_name,
      sourceTypeId: String(raw.type_id),
      episodes: lines[0]?.episodes ?? [],   // 兼容旧调用
      lines,
      raw,
    };
  }
}
```

**关键细节**：

- **超时**：`AbortSignal.timeout(ctx.timeoutMs)`，默认 10s
- **失败后不抛 4xx 等价**：HTTP 200 但 `code !== 1` → 视作业务错（不重试）；HTTP 5xx / 网络错 → 视作瞬态（job 层面重试 3 次）
- **限速**：每 collector 一个 `p-limit`（用 `Collector.rateLimit` 做并发上限），跨 job 共享
- **代理**：`Collector.proxyMode = EDGE_WORKER` 时仅影响**播放**，**采集本身不走代理**（避免增加 CF Worker 负担）

### 2.4 工具函数

放在 `packages/adapters/source/v10-json/parse.ts`，纯函数 + 100% 单测覆盖：

```typescript
export function parsePlayLines(playFrom: string, playUrl: string): RawSourceLine[];
export function parseYear(input: string | number): number | undefined;
export function stripHtml(input: string): string;
export function buildUrl(base: string, query: Record<string, string>): string;
```

---

## 3. 采集流程图（端到端）

```
┌─ scheduler cron 触发 ──────────────────────────────────────┐
│   每整点 +07s : enqueueIncrementalAll(1)                    │
│   每 6h +13m : enqueueIncrementalAll(6)                    │
│   周日 03:23 : enqueueFullAll()                            │
└────────────────────────┬───────────────────────────────────┘
                         ▼
              ┌─────────────────────┐
              │  BullMQ enqueue     │
              │  queue:collect      │
              │  job 数据：         │
              │   { collectorId,    │
              │     type, param }   │
              └──────────┬──────────┘
                         ▼
        ┌────────────────────────────────────────┐
        │  collect-worker × 4                    │
        │                                        │
        │  1. CollectJob.upsert(status=RUNNING)  │
        │  2. adapter = pickAdapter(protocol)    │
        │  3. for page in 1..N:                  │
        │       page = adapter.fetchList(...)    │
        │       for item in page.items:          │
        │         processItem(item) ─────────────┼──► §3.1 入库管线
        │       checkpoint = { page+1 }          │
        │       CollectJob.update({ checkpoint })│
        │  4. Collector.recordRun(success)       │
        │  5. CollectJob.finish(SUCCESS)         │
        └────────────┬───────────────────────────┘
                     │
                     ▼
        ┌────────────────────────────────────────┐
        │  processItem(rawVod):                  │
        │                                        │
        │  fp = fingerprintOf(rawVod)            │
        │  vod = vodRepo.byFingerprint(fp)       │
        │                                        │
        │  if vod is null:                       │
        │    create Vod + Source + Episodes      │
        │    inserted++                          │
        │  else:                                 │
        │    upsert VodSource for this collector │
        │    update Episodes                     │
        │    enqueue queue:merge for this fp     │
        │    attached++                          │
        │                                        │
        │  if rawVod.poster present:             │
        │    enqueue queue:thumbnail             │
        └────────────┬───────────────────────────┘
                     │
                     ▼
        ┌────────────────────────────────────────┐
        │  merge-worker × 2:                     │
        │   - 比较多源元数据（title/intro/...）  │
        │   - 按 Collector.weight 选最高权重源覆盖│
        │   - 重算 rating（多源加权平均）         │
        │   - bumpHot / 触发 Meili 索引更新       │
        ├────────────────────────────────────────┤
        │  thumb-worker × 2:                     │
        │   - 下载海报到 R2                      │
        │   - 计算 BlurHash                      │
        │   - update Vod.poster 到 R2 URL         │
        └────────────────────────────────────────┘
```

### 3.1 `processItem` 详细伪码

```typescript
async function processItem(
  rawVod: RawVod,
  collectorId: string,
  ctx: ProcessCtx,
): Promise<ProcessResult> {
  const fp = fingerprintOf({
    title: rawVod.title,
    year: rawVod.year ?? null,
    director: rawVod.director ?? null,
  });

  // 在事务内做"查 + 决策 + 写入"，保证并发安全
  return await prisma.$transaction(async (tx) => {
    const existing = await tx.vod.findUnique({ where: { fingerprint: fp } });

    if (!existing) {
      const slug = await uniqueSlug(tx, slugifyTitle(rawVod.title, rawVod.year));
      const vod = await tx.vod.create({
        data: {
          slug,
          fingerprint: fp,
          title: rawVod.title,
          titleAlt: rawVod.titleAlt ?? null,
          year: rawVod.year ?? null,
          region: rawVod.region ?? null,
          language: rawVod.language ?? null,
          director: rawVod.director ?? null,
          cast: rawVod.cast ?? null,
          intro: rawVod.intro ?? null,
          poster: rawVod.poster ?? null,
          rating: rawVod.rating ?? null,
          type: inferType(rawVod),
          status: inferStatus(rawVod),
        },
      });
      await upsertSourceAndEpisodes(tx, vod.id, collectorId, rawVod);
      // 分类映射
      await applyCategoryMap(tx, vod.id, collectorId, rawVod.sourceTypeId);
      return { kind: 'inserted', vodId: vod.id };
    }

    await upsertSourceAndEpisodes(tx, existing.id, collectorId, rawVod);
    await applyCategoryMap(tx, existing.id, collectorId, rawVod.sourceTypeId);
    return { kind: 'attached', vodId: existing.id };
  });
}
```

### 3.2 多线路与多集 UPSERT

**核心唯一键**（来自 schema）：

- `VodSource @@unique([collectorId, sourceCode])`
- `VodEpisode @@unique([sourceId, index])`

**多线路决策**：每个 `RawSourceLine` 在 DB 里映射为**一条独立的 VodSource**，`sourceCode` 用 `<vod_id>:<line-name>` 形式（如 `12345:ZUIZIYUN`）。这样：

- 同一影片在同一站的多条线路 → 多条 VodSource，详情页 SourceTabs 能并列展示
- 站方升级线路名 → 新 VodSource 出现，旧的留作历史（自动 health 衰减）

```typescript
async function upsertSourceAndEpisodes(
  tx: Prisma.TransactionClient,
  vodId: string,
  collectorId: string,
  rawVod: RawVod,
): Promise<void> {
  for (const line of rawVod.lines) {
    const sourceCode = `${rawVod.sourceId}:${line.name}`;
    const source = await tx.vodSource.upsert({
      where: { collectorId_sourceCode: { collectorId, sourceCode } },
      update: { qualityTag: line.name },
      create: { vodId, collectorId, sourceCode, qualityTag: line.name },
    });
    // 集层面：先 deleteMany 该 source 下当前不再存在的 index，再 upsert 在册的
    const incomingIndices = line.episodes.map((e) => e.index);
    await tx.vodEpisode.deleteMany({
      where: { sourceId: source.id, index: { notIn: incomingIndices } },
    });
    for (const ep of line.episodes) {
      await tx.vodEpisode.upsert({
        where: { sourceId_index: { sourceId: source.id, index: ep.index } },
        update: { url: ep.url, title: ep.title ?? null, needParse: ep.needParse ?? false },
        create: {
          sourceId: source.id,
          index: ep.index,
          title: ep.title ?? null,
          url: ep.url,
          needParse: ep.needParse ?? false,
        },
      });
    }
  }
}
```

### 3.3 分类映射

```typescript
async function applyCategoryMap(
  tx: Prisma.TransactionClient,
  vodId: string,
  collectorId: string,
  sourceTypeId: string,
): Promise<void> {
  const map = await tx.categoryMap.findUnique({
    where: { collectorId_sourceTypeId: { collectorId, sourceTypeId } },
  });
  if (!map) return;
  await tx.vodCategory.upsert({
    where: { vodId_categoryId: { vodId, categoryId: map.categoryId } },
    update: {},
    create: { vodId, categoryId: map.categoryId },
  });
}
```

> 未配置映射的源分类会被静默跳过——这是 by design：避免新接入采集站时把所有未映射条目堆到默认分类。后台采集面板会高亮"未映射类型"提醒运营建表。

---

## 4. BullMQ 三队列详细设计

### 4.1 队列拓扑

| 队列 | 并发 | 作业类型 | 平均时长 |
|------|------|---------|---------|
| `queue:collect` | 4 | FULL / INCREMENTAL_HOUR / INCREMENTAL_CATEGORY / MANUAL | 几秒 ~ 30 分钟 |
| `queue:merge` | 2 | MERGE_BY_FINGERPRINT | < 100ms |
| `queue:thumbnail` | 2 | CACHE_POSTER / GEN_BLURHASH | 1-3 秒 |

### 4.2 Job payload Zod schema

放在 `packages/shared/src/contracts/jobs/`,用于 worker 入参强校验：

```typescript
// packages/shared/src/contracts/jobs/collect.ts
import { z } from 'zod';
import { cuidSchema } from '../api/common.js';

export const collectJobDataSchema = z.object({
  jobId: cuidSchema,
  collectorId: cuidSchema,
  type: z.enum(['FULL', 'INCREMENTAL_HOUR', 'INCREMENTAL_CATEGORY', 'MANUAL']),
  param: z
    .object({
      hours: z.number().int().positive().optional(),
      sourceTypeId: z.string().optional(),
      ids: z.array(z.string()).optional(),
      page: z.number().int().positive().optional(),
    })
    .optional(),
});
export type CollectJobData = z.infer<typeof collectJobDataSchema>;
```

类似定义 `mergeJobDataSchema` / `thumbnailJobDataSchema`。

### 4.3 重试与失败策略

| 失败类型 | 处理 |
|---------|------|
| 网络超时 / 5xx | BullMQ exponential backoff，3 次重试（1s → 5s → 25s） |
| HTTP 4xx | 不重试，标记 fail 并记 CollectLog.ERROR |
| `code !== 1` 业务错 | 不重试，标记 fail |
| `parsePlayLines` 抛出 | 单条 item 跳过，CollectLog.WARN，不阻塞 page |
| Postgres 唯一冲突（指纹竞争） | 单条 item retry once（理论上 transaction 已避免） |
| BullMQ 进程被 kill | 重启后 BullMQ 自动恢复 RUNNING job；CollectJob.checkpoint 保证不重采 |

### 4.4 断点续采

```typescript
// 每 page 完成后写 checkpoint
await prisma.collectJob.update({
  where: { id: jobId },
  data: { checkpoint: { lastPage: page, fetched, inserted, attached } },
});

// worker 启动时若 status=RUNNING（可能是上次崩溃），从 checkpoint.lastPage+1 续采
const cp = job.checkpoint as { lastPage?: number } | null;
const startPage = (cp?.lastPage ?? 0) + 1;
```

### 4.5 单 collector 互斥

避免同一 collector 同时跑多个 FULL job：

```typescript
const lock = await redis.set(
  `lock:collect:${collectorId}`,
  jobId,
  'EX', 3600, // 1 hour
  'NX',
);
if (!lock) {
  throw new ConflictError('collector already running');
}
// finally: redis.del(`lock:collect:${collectorId}`)
```

---

## 5. 调度器 (apps/scheduler)

### 5.1 6 条 cron

```typescript
// apps/scheduler/src/jobs.ts
import cron from 'node-cron';

export function startScheduler(deps: SchedulerDeps): () => void {
  const tasks = [
    cron.schedule('7 * * * *', () => enqueueIncrementalAll(deps, 1)),
    cron.schedule('13 */6 * * *', () => enqueueIncrementalAll(deps, 6)),
    cron.schedule('23 3 * * 0', () => enqueueFullAll(deps)),
    cron.schedule('*/10 * * * *', () => healthCheckAll(deps)),
    cron.schedule('17 4 * * *', () => recomputeHotness(deps)),
    cron.schedule('41 5 * * *', () => cleanupCollectLogs(deps, 30)),
  ];
  return () => tasks.forEach((t) => t.stop());
}
```

**为什么用奇数分钟**：避免与 BullMQ + Cloudflare 等服务在 :00 :30 :15 :45 这些"惯用整点"撞峰。

### 5.2 健康检查策略

```typescript
async function healthCheckAll(deps: SchedulerDeps): Promise<void> {
  const collectors = await deps.collectorRepo.list({ pageSize: 100 });
  for (const c of collectors.items) {
    if (!c.enabled) continue;
    const adapter = protocolRegistry[c.protocol]();
    const report = await adapter.healthCheck(buildCtx(c));
    if (!report.ok) {
      await deps.collectorRepo.recordRun(c.id, { success: false, error: report.error });
      // successRate 衰减；< 0.3 自动冷却
      const refreshed = await deps.collectorRepo.byId(c.id);
      if (refreshed && refreshed.successRate < 0.3 && !refreshed.cooledUntil) {
        await deps.collectorRepo.cool(c.id, addDays(new Date(), 1));
        await deps.alert.send(`Collector ${c.name} cooled (successRate=${refreshed.successRate})`);
      }
    } else {
      await deps.collectorRepo.recordRun(c.id, { success: true });
    }
  }
}
```

### 5.3 热度衰减

每天凌晨 04:17 执行：所有 Vod `hot *= 0.95`。这样不需要后台行为推送时也能让无人问津的影片自然降权。

```typescript
async function recomputeHotness(deps: SchedulerDeps): Promise<void> {
  await prisma.$executeRaw`UPDATE "Vod" SET "hot" = "hot" * 0.95 WHERE "deletedAt" IS NULL`;
}
```

---

## 6. 后台采集面板

### 6.1 路由与权限

| 路由 | 权限 | 内容 |
|------|------|------|
| `/admin/collect` | `collect:read` | 概览：今日采集 / 失败 / 本周新增；采集站列表 |
| `/admin/collect/[id]` | `collect:read` | 单源详情：最近 50 个 job + 实时日志（SSE） |
| `/admin/collect/[id]/edit` | `collect:edit` | 编辑表单 |
| `/admin/collect/[id]/run` | `collect:run` | POST 触发任务 |
| `/admin/collect/parsers` | `parser:read` | 解析池管理 |
| `/admin/collect/categories` | `collect:edit` | CategoryMap 矩阵 |

### 6.2 采集站列表关键字段

按状态优先级倒序展示：

```
[●冷却] 备用资源站  v10json  权重 30  successRate 0.18  最近 2h 前
        最近错误：HTTP 502 from upstream
        操作：[一键解冻][编辑][禁用]

[●异常] 极速资源站  v10json  权重 80  successRate 0.62  最近 47m 前
        最近错误：parse error at item vod_id=8821
        操作：[全采][1h增量][24h增量][分类增量][编辑]

[●正常] 蓝光资源站  v10json  权重 60  successRate 0.98  最近 13m 前
        总采集：48,231 条
        操作：[全采][1h增量][24h增量][分类增量][编辑]
```

状态规则：

- 🟢 正常：`successRate >= 0.9 && cooledUntil is null`
- 🟡 异常：`successRate < 0.9 && cooledUntil is null`
- 🔴 冷却：`cooledUntil > now`

### 6.3 实时日志 (SSE)

```
GET /api/v1/admin/collect/jobs/:jobId/logs/stream

response:
  Content-Type: text/event-stream
  data: { ts, level, message, detail }
  data: { ts, level, message, detail }
```

BFF 内部：
1. 验证权限 + jobId 归属
2. `redis.subscribe(\`collect:logs:${jobId}\`)`
3. 把每条 message JSON-encode 后写出
4. 客户端断开时 unsubscribe

worker 写日志路径：

```typescript
async function emitLog(jobId: string, level: LogLevel, message: string, detail?: unknown) {
  const payload = { ts: new Date().toISOString(), level, message, detail };
  await Promise.allSettled([
    prisma.collectLog.create({ data: { jobId, level, message, detail: detail as object } }),
    redis.publish(`collect:logs:${jobId}`, JSON.stringify(payload)),
  ]);
}
```

### 6.4 任务队列概览

后台首屏卡片 + 详情页里实时显示：

```
[实时] queue:collect  RUNNING 3 / PENDING 12 / FAILED-24h 2
[实时] queue:merge    RUNNING 0 / PENDING 0  / FAILED-24h 0
[实时] queue:thumb    RUNNING 1 / PENDING 5  / FAILED-24h 0
```

数据源：`bullmq:Queue.getJobCounts()`,直接打 Redis,无需 Postgres。

### 6.5 CategoryMap 矩阵

```
┌─ 极速资源站 ──────────────────────────────────────────┐
│ 源分类          │ 本站分类                            │
│─────────────────│─────────────────────────────────────│
│ 1 动作片        │ [movie-action ▾]      [✓ 已映射]    │
│ 2 喜剧片        │ [movie-comedy ▾]      [✓ 已映射]    │
│ 3 爱情片        │ [movie-romance ▾]     [✓ 已映射]    │
│ 99 神秘新分类   │ [选择本站分类... ▾]   [⚠ 未映射]    │  ← 高亮显示
│ ...                                                   │
└───────────────────────────────────────────────────────┘
```

未映射的源分类条目仍然入库（VodCategory 留空），后台留入口"为这些条目设默认分类"批量补救。

---

## 7. 错误分类与告警

### 7.1 错误等级矩阵

| 错误 | 级别 | 后台展示 | 告警 |
|------|------|---------|------|
| 单条 item 解析失败 | WARN | CollectLog | ❌ |
| 单 page 拉取失败（重试后） | ERROR | CollectLog + CollectJob.error | ❌ |
| 单 job 全失败 | ERROR | CollectJob.status=FAILED | ❌ |
| 同 collector 连续 3 job 失败 | CRITICAL | UI 红色横幅 | ✅ Webhook |
| successRate < 0.3 触发冷却 | CRITICAL | UI 冷却标记 | ✅ Webhook |
| 解析池整体可用率 < 70% | CRITICAL | UI 红色横幅 | ✅ Webhook |

### 7.2 告警通道

环境变量：

```
ALERT_DISCORD_WEBHOOK=https://discord.com/api/webhooks/...
ALERT_TELEGRAM_BOT=...
ALERT_TELEGRAM_CHAT=...
```

实现一个 `AlertSender` 接口，发送方关心的只是 `level + title + message`：

```typescript
export interface AlertSender {
  send(args: { level: 'WARN' | 'ERROR' | 'CRITICAL'; title: string; message: string }): Promise<void>;
}
```

具体实现：`DiscordAlertSender` / `TelegramAlertSender` / `NoopAlertSender`（dev 默认）。

---

## 8. 安全与合规

### 8.1 出站请求伪装

`Collector.referer` / `Collector.userAgent` 可配置。默认 UA：

```
Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36
```

理由：很多 V10 资源站对 fetch / curl 默认 UA 直接 403。

### 8.2 限速防止被对方 banner

- 默认每 collector 5 req/s
- BullMQ Worker 进程间共享 Redis token bucket（`bottleneck` 库或自实现）
- 后台可单源调整

### 8.3 SSRF 防护（重要）

`Collector.apiUrl` 由后台输入 → 必须校验：

```typescript
function assertSafeApiUrl(url: string) {
  const u = new URL(url);
  if (!['http:', 'https:'].includes(u.protocol)) throw new ValidationError('protocol must be http(s)');
  // 防止内网 IP（dev 环境放行 localhost / 192.168 由 env 控制）
  if (PROD && isPrivateHost(u.hostname)) throw new ValidationError('private host not allowed');
}
```

### 8.4 内容版权

D3 决策：本站不持有片源，只存元数据 + 海报。海报缓存到 R2 是为了：

1. 避免 hotlinking（被原站封 IP）
2. 站方下架时仍可显示
3. 加速国内访问

但若收到 DMCA 通知，必须能按 Vod 一键下架（已有 `Vod.isPublished` + `Vod.deletedAt`）。

---

## 9. 性能预算

| 指标 | 目标 |
|------|------|
| 单 collector 全采（5 万条）耗时 | ≤ 30 分钟 |
| 单 page 拉取 + 入库（30 条） | ≤ 5 秒 |
| Vod UPSERT 单条 p95 | ≤ 30ms |
| 后台 SSE 日志延迟 | ≤ 200ms |
| 健康检查全量耗时（10 个 collector） | ≤ 1 分钟 |

---

## 10. 测试策略

### 10.1 单测

- `parsePlayLines` — 多线路 / 集名缺失 / URL 缺失 / 数量不一致 / iframe 标记 / BOM
- `parseYear` — 字符串数字 / 含汉字 / 空 / null
- `stripHtml` — 嵌套标签 / 实体 / 含脚本（清空）
- `JsonV10Adapter.mapVod` — 各字段缺失场景
- `processItem` — 新建 vs 附加 / 多线路 / 分类映射命中 vs 未命中

### 10.2 集成测（testcontainers + nock）

- 起一个 mock V10 站：3 页 × 30 条数据，含 1 条多线路、1 条空 play_url、1 条字段错位
- 跑全采 → 验证 DB 状态：Vod 数 / VodSource 数 / VodEpisode 数 / CollectLog 等级分布

### 10.3 真实站冒烟（仅 manual）

- 后台手动触发"1h 增量"对接 3 个真实站
- 验证：30 分钟内入库数 ≥ 200，CollectLog.ERROR 数 ≤ 5

---

## 11. 决策记录

| # | 决策 | 理由 |
|---|------|------|
| CO-1 | MVP 仅 V10_JSON Adapter，protocolRegistry 预留扩展点 | 90% 资源站兼容，后续 add 新协议零改动业务 |
| CO-2 | 一线路 = 一条 VodSource | 前端 SourceTabs 直接渲染，不需 join 表 |
| CO-3 | sourceCode = `<vod_id>:<line>` | 复合自然键，碰撞极低，便于人肉排查 |
| CO-4 | processItem 在事务内 byFingerprint 后决策 | 防并发同时插入相同 fingerprint |
| CO-5 | CategoryMap 未命中 → 静默跳过 | 避免新接入站把所有未映射条目灌到默认分类，后台高亮提醒运营建表 |
| CO-6 | 采集本身不走 CF Worker 代理 | 避免 worker 流量爆涨；防盗链只针对**播放**侧 |
| CO-7 | BullMQ 重试 3 次 + 指数 backoff | 1s → 5s → 25s 覆盖大多数瞬态故障 |
| CO-8 | 单 collector Redis lock 互斥 | 避免 cron 重叠触发同源多 job |
| CO-9 | 海报缓存到 R2 | hotlinking 防护 + 下架兜底 |
| CO-10 | hot 每天 ×0.95 衰减 | 不需要主动行为推送也能自然降温冷门内容 |

---

## 12. 实施清单（P5 落地时勾选）

- [ ] `packages/adapters/source/types.ts` 接口
- [ ] `packages/adapters/source/v10-json/parse.ts` 工具 + 单测（≥ 25 用例）
- [ ] `packages/adapters/source/v10-json/index.ts` `JsonV10Adapter`
- [ ] `packages/shared/src/contracts/jobs/*.ts` Job payload Zod schemas
- [ ] `apps/collector/src/queues/*.ts` 三队列定义
- [ ] `apps/collector/src/jobs/{full,incremental,merge,thumb}.ts` 处理函数
- [ ] `apps/collector/src/process-item.ts` 入库管线（fingerprint → upsert）
- [ ] `apps/collector/src/index.ts` 入口（启动 workers）
- [ ] `apps/scheduler/src/jobs.ts` 6 条 cron
- [ ] `apps/scheduler/src/index.ts` 入口
- [ ] BFF 路由 `/api/v1/admin/collectors/*`（trigger + list + edit）
- [ ] BFF SSE 路由 `/api/v1/admin/collect/jobs/[id]/logs/stream`
- [ ] 后台 UI `/admin/collect`（列表 + 详情 + 实时日志）
- [ ] 后台 UI `/admin/collect/categories`（映射矩阵）
- [ ] 集成测试（mock V10 站 + 全采 + 状态验证）
- [ ] 接 3 个真实 V10 站做冒烟
- [ ] 回写 `docs/07-implementation-plan.md` P5 进度行

---

> **审阅指南**：重点看 §1（Adapter 接口是否够用）/ §2（V10 协议解析的边界处理）/ §3.1（processItem 事务边界）/ §6（后台面板字段）/ §7（告警分级）。
