---
name: frontend-design
description: Nebula Cinema 前端设计稿（已完成）。来自 ui-ux-pro-max 技能输出，固化为后续所有 UI 实现的依据。
version: 1.0
last_updated: 2026-05-26
status: APPROVED
---

# 🎨 Nebula Cinema · 前端设计稿

> 本文件来自 ui-ux-pro-max 技能输出，作为 UI 实现的不可漂移依据。
> 修改本文件需要用户明确同意。

---

## 一、风格定位

**OLED Dark Mode × Glassmorphism × Parallax Storytelling** 三者融合

- OLED 深空底（#000 / #07091B）真空感
- 玻璃态卡片（blur 18px + 内发光描边），舷窗 / HUD 面板感
- 视差星云：3 层（远静、中动、近粒子）+ 鼠标光晕
- 极光导航：conic-gradient 流动渐变

**避免**：cyberpunk 过曝霓虹 + 扫描线（廉价感）。要电影级冷峻。

---

## 二、配色 Token

```css
/* 背景 */
--bg-void:        #000000;
--bg-deep:        #07091B;
--bg-nebula:      #0F0F23;
--surface-glass:  rgba(255,255,255,0.06);
--border-glow:    rgba(140,160,255,0.18);

/* 主色 */
--primary:        #4F46E5;   /* 星轨紫 */
--secondary:      #06B6D4;   /* 等离子青 */
--accent-aurora:  #A78BFA;   /* 极光紫 */
--accent-plasma:  #22D3EE;   /* 等离子蓝 */
--cta-supernova:  #E11D48;   /* 超新星红 */
--success-jade:   #10B981;
--warning-solar:  #F59E0B;

/* 文本 */
--text-primary:   #F8FAFC;
--text-muted:     #CBD5E1;   /* 正文不低于此 */
--text-dim:       #64748B;

/* 渐变 */
--grad-aurora:  linear-gradient(135deg,#4F46E5 0%,#A78BFA 45%,#22D3EE 100%);
--grad-nebula:  radial-gradient(circle at 30% 20%,#4338CA33,transparent 60%),
                radial-gradient(circle at 80% 70%,#06B6D433,transparent 55%);
--grad-cta:     linear-gradient(120deg,#E11D48,#A78BFA);
```

## 三、字体

| 用途 | 字体 | 中文配套 |
|------|------|---------|
| 显示标题 / Logo / 大数字 | Orbitron 700/900 | HarmonyOS Sans Bold |
| 副标题 / 导航 | Space Grotesk 500/600 | HarmonyOS Sans Medium |
| 正文 / UI | Exo 2 400/500 | Noto Sans SC Regular |
| 数据 / HUD | Share Tech Mono | — |

---

## 四、关键页面 Wireframe

### 1. 首页 `/`
- 浮动玻璃导航（top-4 mx-auto，极光顶光）
- Hero 视差星云 + 焦点轮播（自动静默视频预览）
- 横向滚动轨道：正在热映 / Top10 / 为你推荐 Bento / 最新 / 高分
- 分类星图（行星轨道布局，强交互亮点）
- 三层星空背景：远静 → 中动 → 粒子（鼠标跟随）

### 2. 详情页 `/detail/[id]`
- Backdrop 模糊渐隐 60vh
- 海报 + Orbitron 大字片名 + 极光渐变
- Meta：评分 / 年份 / 时长 / 4K / HDR / 语言 chips
- CTA：播放 / 收藏 / 分享 / 离线
- 选源 Tabs（多采集站线路） + 选集网格（已看/当前/未看三态）
- 演员横向卡 / 剧照 lightbox / 相关推荐
- 评论区 + 弹幕同步入口

### 3. 播放页 `/play/[id]/[ep]/[source]`
- Artplayer/DPlayer 16:9 全宽，影院模式 5% 亮度降级
- 顶/底栏 3 秒无操作自动透明
- 弹幕轨 + 选集抽屉 + 实时评论 + 进度同步
- 切源/切集走 React Query shallow routing

### 4. 分类筛选页 `/list/[type]`
- 类型 / 地区 / 年份 / 排序 chips（sticky）
- 网格 / 列表视图切换
- 虚拟滚动 + 骨架屏

### 5. 搜索 `/search`
- 大输入框 + 光晕
- 实时建议下拉（影视/演员/类型/片单）
- ⌘K spotlight 浮层

### 6. 用户中心 `/user`
- 玻璃侧边栏（继续观看 / 收藏 / 历史 / 下载 / 订阅 / 设置）
- 观影宇宙仪表盘：累计时长 / 类型雷达 / 月度热力图
- 想看清单 / 最近评论 / 成就徽章

---

## 五、核心组件清单

**布局**：SpaceBackground / AuroraNav / CommandPalette / Footer

**影视卡**：MovieCard / MovieCardWide / MovieCardBento / MovieRail / MovieGrid / RankNumber / Top10Rail

**详情/播放**：BackdropHero / MetaRow / SourceTabs / EpisodeGrid / ActorRail / Player / DanmakuLayer / CinemaModeToggle / SubtitleLoader

**通用**：GlassCard / GlowButton / RatingStar / FilterChip / SkeletonPoster / Toast / LoadingNebula / ParallaxLayer / MagneticHover / CursorAura

**用户中心**：WatchHeatmap / GenreRadar / ContinueWatching / AchievementBadge

---

## 六、动画规范

| 场景 | 时长 | 缓动 |
|------|------|------|
| 卡片 hover | 200ms | ease-out（scale 1→1.03） |
| 卡片视频预览 | 500ms 延迟 | muted/preload=none，离开 pause |
| 路由切换 | 300ms | cubic-bezier(.4,0,.2,1) |
| 模态/抽屉 | 250ms | spring(300, 30) |
| 大标题入场 | 600ms 错落 80ms | spring（字符级 stagger） |
| 横向轨道翻页 | 400ms | ease-in-out（scroll-snap-x） |

**强制**：尊重 `prefers-reduced-motion`；移动端禁视频 hover 改长按 500ms。

---

## 七、自检清单（已通过）

- ✅ 零 emoji（全部 lucide-react SVG）
- ✅ 所有可点击元素 `cursor-pointer`
- ✅ 主文本 #F8FAFC 在深底 ≥ 7:1（AAA）
- ✅ 玻璃元素 blur 18px + 1px border-glow 在深底可视
- ✅ 浮动导航 top-4 mx-4 + 内容 pt-24 避遮挡
- ✅ z-index 系统：背景 -10 / 内容 10 / 导航 40 / 模态 50 / Toast 60
- ✅ 断点：375 / 768 / 1024 / 1440 全测
- ✅ 焦点环、Tab 顺序、aria-label 全覆盖
- ✅ 视频预览 muted/playsInline/preload=none
- ✅ prefers-reduced-motion 兜底
