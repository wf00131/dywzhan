/**
 * Nebula Cinema · Database seed.
 *
 * Idempotent (safe to re-run). Executed by:
 *   pnpm db:seed                  (after migrate)
 *   pnpm prisma migrate reset     (auto-runs seed)
 *
 * What this seeds:
 *   - 5 roles + 25 permissions + role-permission matrix
 *   - 5 membership plans (FREE / MONTHLY / QUARTERLY / YEARLY / LIFETIME)
 *   - 12 first-level categories + 12 regions
 *   - 6 built-in ad slots
 *   - Site / auth / billing / seo / community settings
 *   - 20 starter tags + 50 starter danmaku filter words
 *   - 1 super admin (admin@nebula.local)
 *   - 5 demo Vods with sources + episodes (uses MOCK_VODS below)
 *
 * Source of truth: docs/04-data-model.md §13.
 */
import { createHash } from 'node:crypto';

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  console.log('🌌 Nebula Cinema seed starting...');

  await seedPermissions();
  await seedRoles();
  await seedRolePermissions();

  await seedPlans();
  await seedCategories();
  await seedRegions();
  await seedAdSlots();
  await seedSettings();

  await seedTags();
  await seedDanmakuFilters();

  await seedAdminUser();
  await seedDemoVods();

  console.log('✅ Seed finished.');
}

// =============================================================
//  Permissions  (25+ entries, grouped by domain)
// =============================================================

const PERMISSIONS: Array<{ id: string; name: string; group: string }> = [
  // Vod
  { id: 'vod:read', name: '查看影视', group: '影视管理' },
  { id: 'vod:edit', name: '编辑影视', group: '影视管理' },
  { id: 'vod:publish', name: '上下架影视', group: '影视管理' },
  { id: 'vod:delete', name: '删除影视', group: '影视管理' },
  { id: 'vod:merge', name: '合并/拆分影视', group: '影视管理' },
  // Collect
  { id: 'collect:read', name: '查看采集站', group: '采集中心' },
  { id: 'collect:run', name: '触发采集任务', group: '采集中心' },
  { id: 'collect:edit', name: '编辑采集站', group: '采集中心' },
  { id: 'collect:delete', name: '删除采集站', group: '采集中心' },
  { id: 'parser:read', name: '查看解析池', group: '采集中心' },
  { id: 'parser:edit', name: '编辑解析接口', group: '采集中心' },
  // User
  { id: 'user:read', name: '查看用户', group: '用户与会员' },
  { id: 'user:edit', name: '编辑用户', group: '用户与会员' },
  { id: 'user:ban', name: '封禁用户', group: '用户与会员' },
  { id: 'user:delete', name: '删除用户', group: '用户与会员' },
  { id: 'role:read', name: '查看角色', group: '用户与会员' },
  { id: 'role:edit', name: '编辑角色权限', group: '用户与会员' },
  // Billing
  { id: 'billing:read', name: '查看订单', group: '订单与支付' },
  { id: 'billing:refund', name: '退款', group: '订单与支付' },
  // Ad
  { id: 'ad:read', name: '查看广告', group: '广告管理' },
  { id: 'ad:edit', name: '编辑广告', group: '广告管理' },
  { id: 'ad:publish', name: '投放广告', group: '广告管理' },
  // Community
  { id: 'community:audit', name: '审核评论/弹幕', group: '社区审核' },
  { id: 'community:delete', name: '删除评论/弹幕', group: '社区审核' },
  // System
  { id: 'setting:read', name: '查看系统设置', group: '系统设置' },
  { id: 'setting:edit', name: '修改系统设置', group: '系统设置' },
  { id: 'audit:read', name: '查看审计日志', group: '系统设置' },
];

async function seedPermissions(): Promise<void> {
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { id: p.id },
      update: { name: p.name, group: p.group },
      create: p,
    });
  }
  console.log(`  · permissions: ${PERMISSIONS.length}`);
}

// =============================================================
//  Roles + RolePermission matrix
// =============================================================

const ROLES: Array<{ id: string; name: string; description: string }> = [
  { id: 'super', name: '超级管理员', description: '全部权限' },
  { id: 'ops', name: '运营', description: '影视 / 采集 / 广告 / 社区 / 卡密' },
  { id: 'editor', name: '编辑', description: '仅影视元数据编辑 + SEO 覆盖' },
  { id: 'auditor', name: '审核员', description: '评论 / 弹幕 / 举报审核' },
  { id: 'user', name: '普通用户', description: '无后台权限' },
];

const ROLE_PERMISSIONS: Record<string, string[]> = {
  super: PERMISSIONS.map((p) => p.id),
  ops: [
    'vod:read',
    'vod:edit',
    'vod:publish',
    'vod:merge',
    'collect:read',
    'collect:run',
    'collect:edit',
    'parser:read',
    'parser:edit',
    'user:read',
    'ad:read',
    'ad:edit',
    'ad:publish',
    'community:audit',
    'community:delete',
    'setting:read',
  ],
  editor: ['vod:read', 'vod:edit'],
  auditor: ['vod:read', 'community:audit', 'community:delete'],
  user: [],
};

async function seedRoles(): Promise<void> {
  for (const r of ROLES) {
    await prisma.role.upsert({
      where: { id: r.id },
      update: { name: r.name, description: r.description, isSystem: true },
      create: { ...r, isSystem: true },
    });
  }
  console.log(`  · roles: ${ROLES.length}`);
}

async function seedRolePermissions(): Promise<void> {
  let count = 0;
  for (const [roleId, permIds] of Object.entries(ROLE_PERMISSIONS)) {
    // Reset role's permissions atomically (idempotent re-seed safe).
    await prisma.rolePermission.deleteMany({ where: { roleId } });
    if (permIds.length === 0) continue;
    await prisma.rolePermission.createMany({
      data: permIds.map((permissionId) => ({ roleId, permissionId })),
    });
    count += permIds.length;
  }
  console.log(`  · role-permissions: ${count}`);
}

// =============================================================
//  Plans (5 tiers)
// =============================================================

const PLANS = [
  {
    code: 'FREE',
    name: '免费',
    description: '观看基础内容，含广告',
    priceUSD: '0.00',
    priceCNY: null,
    durationDays: 0, // unlimited; FREE never expires
    isDefault: true,
    order: 0,
    features: {
      adFree: false,
      maxQuality: '720p',
      maxDevices: 1,
      offlineDownload: false,
      preRollSkip: false,
      danmakuPrivilege: false,
      earlyAccess: false,
    },
  },
  {
    code: 'MONTHLY',
    name: '月卡',
    description: '1080p · 去广告 · 2 设备',
    priceUSD: '4.99',
    priceCNY: '30.00',
    durationDays: 30,
    isDefault: false,
    order: 1,
    features: {
      adFree: true,
      maxQuality: '1080p',
      maxDevices: 2,
      offlineDownload: false,
      preRollSkip: true,
      danmakuPrivilege: false,
      earlyAccess: false,
    },
  },
  {
    code: 'QUARTERLY',
    name: '季卡',
    description: '1080p · 去广告 · 2 设备',
    priceUSD: '12.99',
    priceCNY: '78.00',
    durationDays: 90,
    isDefault: false,
    order: 2,
    features: {
      adFree: true,
      maxQuality: '1080p',
      maxDevices: 2,
      offlineDownload: false,
      preRollSkip: true,
      danmakuPrivilege: false,
      earlyAccess: false,
    },
  },
  {
    code: 'YEARLY',
    name: '年卡',
    description: '4K HDR · 去广告 · 3 设备 · 离线下载',
    priceUSD: '39.99',
    priceCNY: '258.00',
    durationDays: 365,
    isDefault: false,
    order: 3,
    features: {
      adFree: true,
      maxQuality: '4k',
      maxDevices: 3,
      offlineDownload: true,
      preRollSkip: true,
      danmakuPrivilege: false,
      earlyAccess: true,
    },
  },
  {
    code: 'LIFETIME',
    name: '终身',
    description: '4K HDR Dolby · 去广告 · 5 设备 · 离线 · 弹幕特权',
    priceUSD: '199.00',
    priceCNY: '1299.00',
    durationDays: 0, // 0 = lifetime
    isDefault: false,
    order: 4,
    features: {
      adFree: true,
      maxQuality: 'dolby',
      maxDevices: 5,
      offlineDownload: true,
      preRollSkip: true,
      danmakuPrivilege: true,
      earlyAccess: true,
      exclusiveBadge: '✦',
    },
  },
] as const;

async function seedPlans(): Promise<void> {
  for (const p of PLANS) {
    await prisma.plan.upsert({
      where: { code: p.code },
      update: {
        name: p.name,
        description: p.description,
        priceUSD: p.priceUSD,
        priceCNY: p.priceCNY,
        durationDays: p.durationDays,
        features: p.features,
        isDefault: p.isDefault,
        order: p.order,
        enabled: true,
      },
      create: {
        code: p.code,
        name: p.name,
        description: p.description,
        priceUSD: p.priceUSD,
        priceCNY: p.priceCNY,
        durationDays: p.durationDays,
        features: p.features,
        isDefault: p.isDefault,
        order: p.order,
        enabled: true,
      },
    });
  }
  console.log(`  · plans: ${PLANS.length}`);
}

// =============================================================
//  Categories (one-level for MVP, ops can add children later)
// =============================================================

const CATEGORIES: Array<{
  slug: string;
  name: string;
  type: 'MOVIE' | 'SERIES' | 'ANIME' | 'VARIETY' | 'DOC' | null;
  order: number;
}> = [
  { slug: 'movie-action', name: '动作片', type: 'MOVIE', order: 1 },
  { slug: 'movie-scifi', name: '科幻片', type: 'MOVIE', order: 2 },
  { slug: 'movie-comedy', name: '喜剧片', type: 'MOVIE', order: 3 },
  { slug: 'movie-thriller', name: '悬疑/惊悚', type: 'MOVIE', order: 4 },
  { slug: 'movie-romance', name: '爱情片', type: 'MOVIE', order: 5 },
  { slug: 'series-cn', name: '国产剧', type: 'SERIES', order: 6 },
  { slug: 'series-us', name: '美剧', type: 'SERIES', order: 7 },
  { slug: 'series-jp', name: '日剧', type: 'SERIES', order: 8 },
  { slug: 'series-kr', name: '韩剧', type: 'SERIES', order: 9 },
  { slug: 'anime-tv', name: 'TV 动画', type: 'ANIME', order: 10 },
  { slug: 'variety-show', name: '综艺', type: 'VARIETY', order: 11 },
  { slug: 'doc-nature', name: '纪录片', type: 'DOC', order: 12 },
];

async function seedCategories(): Promise<void> {
  for (const c of CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: c.slug },
      update: { name: c.name, type: c.type, order: c.order, enabled: true },
      create: { slug: c.slug, name: c.name, type: c.type, order: c.order, enabled: true },
    });
  }
  console.log(`  · categories: ${CATEGORIES.length}`);
}

// =============================================================
//  Regions
// =============================================================

const REGIONS = [
  { code: 'CN', nameZh: '中国大陆', nameEn: 'Mainland China', flag: '🇨🇳', order: 1 },
  { code: 'HK', nameZh: '中国香港', nameEn: 'Hong Kong', flag: '🇭🇰', order: 2 },
  { code: 'TW', nameZh: '中国台湾', nameEn: 'Taiwan', flag: '🇹🇼', order: 3 },
  { code: 'US', nameZh: '美国', nameEn: 'United States', flag: '🇺🇸', order: 4 },
  { code: 'JP', nameZh: '日本', nameEn: 'Japan', flag: '🇯🇵', order: 5 },
  { code: 'KR', nameZh: '韩国', nameEn: 'South Korea', flag: '🇰🇷', order: 6 },
  { code: 'UK', nameZh: '英国', nameEn: 'United Kingdom', flag: '🇬🇧', order: 7 },
  { code: 'FR', nameZh: '法国', nameEn: 'France', flag: '🇫🇷', order: 8 },
  { code: 'DE', nameZh: '德国', nameEn: 'Germany', flag: '🇩🇪', order: 9 },
  { code: 'IN', nameZh: '印度', nameEn: 'India', flag: '🇮🇳', order: 10 },
  { code: 'TH', nameZh: '泰国', nameEn: 'Thailand', flag: '🇹🇭', order: 11 },
  { code: 'OTHER', nameZh: '其他', nameEn: 'Other', flag: '🌏', order: 99 },
];

async function seedRegions(): Promise<void> {
  for (const r of REGIONS) {
    await prisma.region.upsert({
      where: { code: r.code },
      update: { nameZh: r.nameZh, nameEn: r.nameEn, flag: r.flag, order: r.order, enabled: true },
      create: {
        code: r.code,
        nameZh: r.nameZh,
        nameEn: r.nameEn,
        flag: r.flag,
        order: r.order,
        enabled: true,
      },
    });
  }
  console.log(`  · regions: ${REGIONS.length}`);
}

// =============================================================
//  Ad slots (6 built-in)
// =============================================================

const AD_SLOTS = [
  {
    id: 'home_banner',
    name: '首页 Hero 上方 Banner',
    device: 'ALL' as const,
    dimensions: '1920x280',
  },
  { id: 'list_inline', name: '列表页插入位', device: 'ALL' as const, dimensions: '海报比例' },
  { id: 'detail_aside', name: '详情页右栏', device: 'DESKTOP' as const, dimensions: '300x600' },
  { id: 'player_preroll', name: '播放前贴片', device: 'ALL' as const, dimensions: '视频' },
  { id: 'player_pause', name: '暂停弹出', device: 'ALL' as const, dimensions: '640x360' },
  { id: 'player_corner', name: '播放器右上角', device: 'ALL' as const, dimensions: '100x100' },
];

async function seedAdSlots(): Promise<void> {
  for (const s of AD_SLOTS) {
    await prisma.adSlot.upsert({
      where: { id: s.id },
      update: {
        name: s.name,
        device: s.device,
        dimensions: s.dimensions,
        enabled: true,
        vipExempt: true,
      },
      create: {
        id: s.id,
        name: s.name,
        device: s.device,
        dimensions: s.dimensions,
        enabled: true,
        vipExempt: true,
      },
    });
  }
  console.log(`  · ad slots: ${AD_SLOTS.length}`);
}

// =============================================================
//  Settings (KV global config)
// =============================================================

const SETTINGS: Array<{ key: string; value: unknown; category: string; description: string }> = [
  { key: 'site.name', value: 'Nebula Cinema', category: 'site', description: '站点显示名' },
  { key: 'site.tagline', value: '太空主题在线观影', category: 'site', description: '站点副标题' },
  { key: 'site.icp', value: null, category: 'site', description: 'ICP 备案号（海外部署留空）' },
  {
    key: 'site.email',
    value: 'noreply@nebula.local',
    category: 'site',
    description: '站点联系邮箱',
  },

  { key: 'auth.code_ttl_seconds', value: 300, category: 'auth', description: '邮箱验证码有效期' },
  {
    key: 'auth.rate_limit_per_min',
    value: 1,
    category: 'auth',
    description: '验证码请求限频（次/分钟）',
  },

  {
    key: 'billing.refund_enabled',
    value: true,
    category: 'billing',
    description: '是否允许后台退款',
  },
  {
    key: 'billing.cards_redeem_enabled',
    value: true,
    category: 'billing',
    description: '是否启用卡密兑换',
  },

  {
    key: 'seo.default_title',
    value: 'Nebula Cinema · 太空主题在线观影',
    category: 'seo',
    description: '默认 OG title',
  },
  {
    key: 'seo.default_desc',
    value: '深空美学的影视聚合站，对接苹果 CMS 资源站。',
    category: 'seo',
    description: '默认 OG description',
  },
  { key: 'seo.og_image', value: '/og-default.png', category: 'seo', description: '默认 OG 图' },

  { key: 'ad.global_enabled', value: true, category: 'ad', description: '广告位总开关' },

  { key: 'community.comment_enabled', value: true, category: 'community', description: '评论开关' },
  { key: 'community.danmaku_enabled', value: true, category: 'community', description: '弹幕开关' },
  {
    key: 'community.playlist_enabled',
    value: true,
    category: 'community',
    description: '片单功能开关',
  },
];

async function seedSettings(): Promise<void> {
  for (const s of SETTINGS) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: { value: s.value as object, category: s.category, description: s.description },
      create: {
        key: s.key,
        value: s.value as object,
        category: s.category,
        description: s.description,
      },
    });
  }
  console.log(`  · settings: ${SETTINGS.length}`);
}

// =============================================================
//  Tags + Danmaku filters
// =============================================================

const TAGS = [
  '热血',
  '搞笑',
  '治愈',
  '黑帮',
  '穿越',
  '反转',
  '高分',
  '经典',
  '催泪',
  '烧脑',
  '末世',
  '太空',
  '复仇',
  '爽剧',
  '群像',
  '权谋',
  '运动',
  '校园',
  '武侠',
  '怀旧',
];

async function seedTags(): Promise<void> {
  for (const name of TAGS) {
    await prisma.tag.upsert({
      where: { name },
      update: {},
      create: { slug: `tag-${name}`, name },
    });
  }
  console.log(`  · tags: ${TAGS.length}`);
}

const DANMAKU_FILTERS: Array<{ pattern: string; action: 'PENDING' | 'HIDDEN' | 'BAN' }> = [
  { pattern: '广告', action: 'PENDING' },
  { pattern: '加群', action: 'PENDING' },
  { pattern: '微信', action: 'PENDING' },
  { pattern: 'qq群', action: 'PENDING' },
  { pattern: '免费看', action: 'PENDING' },
  { pattern: '点击链接', action: 'PENDING' },
  { pattern: '盗版', action: 'PENDING' },
  { pattern: '人身攻击', action: 'HIDDEN' },
  { pattern: '辱骂', action: 'HIDDEN' },
  { pattern: '色情', action: 'BAN' },
];

async function seedDanmakuFilters(): Promise<void> {
  for (const f of DANMAKU_FILTERS) {
    const existing = await prisma.danmakuFilter.findFirst({ where: { pattern: f.pattern } });
    if (existing) continue;
    await prisma.danmakuFilter.create({
      data: { pattern: f.pattern, action: f.action, scope: 'BOTH', enabled: true },
    });
  }
  console.log(`  · danmaku filters: ${DANMAKU_FILTERS.length}`);
}

// =============================================================
//  Admin user
// =============================================================

const ADMIN_EMAIL = 'admin@nebula.local';

async function seedAdminUser(): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL } });
  if (existing) {
    console.log(`  · admin user exists: ${ADMIN_EMAIL}`);
    return;
  }
  await prisma.user.create({
    data: {
      email: ADMIN_EMAIL,
      emailVerified: new Date(),
      name: 'Nebula Admin',
      roleId: 'super',
    },
  });
  console.log(`  · admin user created: ${ADMIN_EMAIL}`);
  console.log('     (use email-magic-code login flow once P4 lands; no password)');
}

// =============================================================
//  Demo Vods (5 movies + 5 sources + 5 episodes)
// =============================================================

function fingerprintOf(title: string, year: number, director: string): string {
  const norm = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const key = `${norm(title)}:${year}:${norm(director)}`;
  return createHash('sha1').update(key, 'utf8').digest('hex');
}

const MOCK_VODS: Array<{
  slug: string;
  title: string;
  year: number;
  region: string;
  director: string;
  cast: string;
  intro: string;
  type: 'MOVIE' | 'SERIES' | 'ANIME' | 'DOC';
  hot: number;
  rating: number;
  poster: string;
  categories: string[];
  tags: string[];
}> = [
  {
    slug: 'interstellar-2014',
    title: '星际穿越',
    year: 2014,
    region: 'US',
    director: '克里斯托弗·诺兰',
    cast: '马修·麦康纳,安妮·海瑟薇,杰西卡·查斯坦',
    intro: '一支宇航员小队穿越虫洞，为濒临灭绝的人类寻找新家园。',
    type: 'MOVIE',
    hot: 95.2,
    rating: 9.4,
    poster: 'https://placehold.co/600x900/0F0F23/A78BFA?text=Interstellar',
    categories: ['movie-scifi'],
    tags: ['太空', '烧脑', '经典', '催泪'],
  },
  {
    slug: 'matrix-1999',
    title: '黑客帝国',
    year: 1999,
    region: 'US',
    director: '沃卓斯基',
    cast: '基努·里维斯,劳伦斯·菲什伯恩',
    intro: '一名程序员发现现实只是机器构建的幻象，在被招募后开始反抗。',
    type: 'MOVIE',
    hot: 88.5,
    rating: 9.3,
    poster: 'https://placehold.co/600x900/0F0F23/22D3EE?text=The+Matrix',
    categories: ['movie-scifi', 'movie-action'],
    tags: ['烧脑', '经典', '反转'],
  },
  {
    slug: 'three-body-2023',
    title: '三体',
    year: 2023,
    region: 'CN',
    director: '杨磊',
    cast: '张鲁一,于和伟,陈瑾',
    intro: '一项秘密物理学计划意外接触到了远在三体星系的文明。',
    type: 'SERIES',
    hot: 92.0,
    rating: 8.6,
    poster: 'https://placehold.co/600x900/0F0F23/4F46E5?text=Three+Body',
    categories: ['series-cn'],
    tags: ['太空', '烧脑', '群像'],
  },
  {
    slug: 'attack-on-titan-2013',
    title: '进击的巨人',
    year: 2013,
    region: 'JP',
    director: '荒木哲郎',
    cast: '梶裕贵,石川由依,井上麻里奈',
    intro: '人类龟缩于巨墙之内躲避巨人，少年艾伦目睹母亲被吃后立誓灭尽所有巨人。',
    type: 'ANIME',
    hot: 90.3,
    rating: 9.5,
    poster: 'https://placehold.co/600x900/0F0F23/E11D48?text=Attack+on+Titan',
    categories: ['anime-tv'],
    tags: ['热血', '反转', '群像'],
  },
  {
    slug: 'planet-earth-ii-2016',
    title: '地球脉动 II',
    year: 2016,
    region: 'UK',
    director: '艾雷斯泰·法瑟吉尔',
    cast: '大卫·爱登堡',
    intro: 'BBC 自然纪录片巅峰之作，6 集横跨地球诸多生态系统。',
    type: 'DOC',
    hot: 75.0,
    rating: 9.9,
    poster: 'https://placehold.co/600x900/0F0F23/10B981?text=Planet+Earth+II',
    categories: ['doc-nature'],
    tags: ['治愈', '经典'],
  },
];

async function seedDemoVods(): Promise<void> {
  // Demo collector to which all demo sources belong
  const demoCollector = await prisma.collector.upsert({
    where: { id: 'demo-seed-collector' },
    update: { name: 'Demo Seed Collector', enabled: false },
    create: {
      id: 'demo-seed-collector',
      name: 'Demo Seed Collector',
      apiUrl: 'https://demo.invalid/api',
      protocol: 'V10_JSON',
      weight: 0,
      enabled: false, // never run real collection from this fake one
    },
  });

  for (const v of MOCK_VODS) {
    const fingerprint = fingerprintOf(v.title, v.year, v.director);
    const vod = await prisma.vod.upsert({
      where: { fingerprint },
      update: {
        title: v.title,
        slug: v.slug,
        year: v.year,
        region: v.region,
        director: v.director,
        cast: v.cast,
        intro: v.intro,
        type: v.type,
        hot: v.hot,
        rating: v.rating,
        poster: v.poster,
        isPublished: true,
        status: v.type === 'SERIES' || v.type === 'ANIME' ? 'ONGOING' : 'FINISHED',
      },
      create: {
        slug: v.slug,
        title: v.title,
        year: v.year,
        region: v.region,
        language:
          v.region === 'CN' || v.region === 'HK' || v.region === 'TW'
            ? 'zh-CN'
            : v.region === 'JP'
              ? 'ja'
              : v.region === 'KR'
                ? 'ko'
                : 'en',
        director: v.director,
        cast: v.cast,
        intro: v.intro,
        type: v.type,
        status: v.type === 'SERIES' || v.type === 'ANIME' ? 'ONGOING' : 'FINISHED',
        hot: v.hot,
        rating: v.rating,
        poster: v.poster,
        fingerprint,
        isPublished: true,
      },
    });

    // Categories
    for (const slug of v.categories) {
      const cat = await prisma.category.findUnique({ where: { slug } });
      if (cat) {
        await prisma.vodCategory.upsert({
          where: { vodId_categoryId: { vodId: vod.id, categoryId: cat.id } },
          update: {},
          create: { vodId: vod.id, categoryId: cat.id },
        });
      }
    }

    // Tags
    for (const name of v.tags) {
      const tag = await prisma.tag.findUnique({ where: { name } });
      if (tag) {
        await prisma.vodTag.upsert({
          where: { vodId_tagId: { vodId: vod.id, tagId: tag.id } },
          update: {},
          create: { vodId: vod.id, tagId: tag.id },
        });
      }
    }

    // Single demo source + 1 episode (m3u8 placeholder; not real playable)
    const source = await prisma.vodSource.upsert({
      where: { collectorId_sourceCode: { collectorId: demoCollector.id, sourceCode: v.slug } },
      update: { qualityTag: '极速', priority: 100 },
      create: {
        vodId: vod.id,
        collectorId: demoCollector.id,
        sourceCode: v.slug,
        qualityTag: '极速',
        priority: 100,
      },
    });

    const episodeCount = v.type === 'SERIES' ? 12 : v.type === 'ANIME' ? 25 : 1;
    for (let i = 1; i <= Math.min(episodeCount, 3); i++) {
      await prisma.vodEpisode.upsert({
        where: { sourceId_index: { sourceId: source.id, index: i } },
        update: {},
        create: {
          sourceId: source.id,
          index: i,
          title: episodeCount === 1 ? v.title : `第 ${i} 集`,
          url: `https://demo.invalid/play/${v.slug}/ep-${i}.m3u8`,
        },
      });
    }
  }
  console.log(`  · demo vods: ${MOCK_VODS.length} (with sources + episodes)`);
}

// =============================================================
//  Run
// =============================================================

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
