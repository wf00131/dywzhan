/**
 * @nebula/shared/contracts/api barrel.
 *
 * One file per endpoint group. Add new groups here when introducing new APIs.
 * The 13 endpoint groups in spec §9.1 map to:
 *   - common.ts        shared atoms (pagination, ids, slug, ...)
 *   - auth.ts          /api/v1/auth/*
 *   - vod.ts           /api/v1/vod/*  /api/v1/list  /api/v1/search
 *   - play.ts          /api/v1/parse  /api/v1/proxy/sign  /api/v1/play/progress
 *   - community.ts     /api/v1/vod/[slug]/comments|danmakus  /api/v1/comments/*
 *   - me.ts            /api/v1/me/*
 *   - billing.ts       /api/v1/billing/*
 *   - realtime.ts      /api/v1/realtime/token
 *   - ad.ts            /api/v1/ads/*
 *   - admin.ts         /api/v1/admin/*  (RBAC-gated writes)
 */
export * from './common.js';
export * from './auth.js';
export * from './vod.js';
export * from './play.js';
export * from './community.js';
export * from './me.js';
export * from './billing.js';
export * from './realtime.js';
export * from './ad.js';
export * from './admin.js';
