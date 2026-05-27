# 🌌 Nebula Cinema

太空主题的在线观影站点，类苹果 CMS（MacCMS V10）的功能矩阵。
**Vercel 前台/后台/BFF + VPS Worker(采集/弹幕/调度/DB/Redis/Meilisearch)** 的混合架构。

> 设计阶段已全部完成，详见 [docs/](docs/)。
> 你正在看的是 **P1 基础设施 + monorepo 骨架**。

---

## 文档矩阵

| 文件                                                             | 内容                                               |
| ---------------------------------------------------------------- | -------------------------------------------------- |
| [docs/PROJECT_ANCHOR.md](docs/PROJECT_ANCHOR.md)                 | 北极星锚点（防上下文漂移）                         |
| [docs/01-frontend-design.md](docs/01-frontend-design.md)         | 前端设计稿（tokens / 字体 / wireframe / 组件清单） |
| [docs/02-brainstorm-workbook.md](docs/02-brainstorm-workbook.md) | 头脑风暴工作簿（9 步流程留痕）                     |
| [docs/03-spec.md](docs/03-spec.md)                               | 设计规格书（14 章）                                |
| [docs/07-implementation-plan.md](docs/07-implementation-plan.md) | 实施计划（P1-P15 + 6 批次依赖）                    |

工作纪律：写代码前先重读锚点 + spec 对应章节，详见 [docs/README.md](docs/README.md)。

---

## 仓库结构

```
nebula-cinema/
├─ apps/
│  ├─ web/              # Next.js 14 (前台 + 后台 + BFF API)
│  ├─ collector/        # VPS BullMQ 消费者（P5 起步）
│  ├─ realtime/         # VPS WebSocket 弹幕（P8 起步）
│  └─ scheduler/        # VPS node-cron 调度器（P5 起步）
├─ packages/
│  ├─ db/               # Prisma schema + Repository（P2 起步）
│  ├─ shared/           # Zod 契约 + 业务类型 + 常量（P3 起步）
│  ├─ adapters/         # SourceAdapter / PlayerAdapter / PaymentAdapter
│  ├─ auth/             # NextAuth + Magic Code + RBAC（P4 起步）
│  ├─ ui/               # 共享 UI 组件（P6 完整化）
│  └─ config/           # tsconfig / eslint / tailwind 共享基线
├─ infra/
│  ├─ docker-compose.yml   # postgres + redis + meilisearch + caddy
│  ├─ caddy/Caddyfile      # 反代 + 自动 HTTPS
│  └─ cloudflare-worker/   # m3u8/ts 防盗链代理（P7 完整化）
├─ .github/workflows/ci.yml
└─ docs/
```

---

## 前置依赖

| 工具             | 版本                          |
| ---------------- | ----------------------------- |
| Node.js          | 20.11+（见 [.nvmrc](.nvmrc)） |
| pnpm             | 9.12.3+                       |
| Docker           | 24+（用于本地 VPS 依赖）      |
| Wrangler（可选） | 3.78+（仅 P7 部署 CF Worker） |

```bash
# 首次安装
nvm install
corepack enable
corepack prepare pnpm@9.12.3 --activate
```

---

## 启动开发环境

```bash
# 1. 安装依赖
pnpm install

# 2. 启动 VPS 侧依赖（postgres / redis / meilisearch）
cp .env.example .env
pnpm infra:up

# 3. 启动 Web 前台（http://localhost:3000）
pnpm dev --filter=@nebula/web

# 看日志 / 关闭
pnpm infra:logs
pnpm infra:down
```

---

## 常用脚本

| 命令              | 说明                            |
| ----------------- | ------------------------------- |
| `pnpm dev`        | turbo 并行启动所有 app dev 模式 |
| `pnpm build`      | 全仓库构建                      |
| `pnpm typecheck`  | 类型检查                        |
| `pnpm lint`       | ESLint                          |
| `pnpm format`     | Prettier 格式化                 |
| `pnpm test`       | 全仓单测                        |
| `pnpm infra:up`   | 起本地 VPS 依赖                 |
| `pnpm infra:down` | 关本地 VPS 依赖                 |

子 app/包的脚本经 `--filter`：

```bash
pnpm --filter=@nebula/web dev
pnpm --filter=@nebula/collector dev
pnpm --filter=@nebula/db build
```

---

## 当前进度（P1 完成）

- ✅ pnpm + turbo monorepo 骨架
- ✅ 4 个 apps 骨架（web / collector / realtime / scheduler）
- ✅ 6 个 packages 骨架（db / shared / adapters / auth / ui / config）
- ✅ 共享 tsconfig / eslint / tailwind 基线
- ✅ docker-compose 本地依赖（postgres / redis / meilisearch / caddy）
- ✅ Cloudflare Worker 占位 + wrangler.toml
- ✅ GitHub Actions CI（lint / typecheck / build / format）
- ✅ web hello world（含太空主题色 token + 玻璃卡片，验证跨包链路）

下一步 → **P2 数据层**（写 [docs/04-data-model.md](docs/04-data-model.md) 完整 Prisma schema、迁移、Repository 抽象），见 [docs/07-implementation-plan.md §2](docs/07-implementation-plan.md)。
