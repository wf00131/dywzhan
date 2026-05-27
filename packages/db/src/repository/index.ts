/**
 * Repository implementations barrel.
 *
 * Each Repository:
 *  1. Implements an interface declared in @nebula/shared/contracts/repository.
 *  2. Receives the prisma client via constructor injection (testability).
 *  3. Exports a default singleton (using the shared `prisma` from ../client.ts)
 *     for production / dev use, plus the class for tests with custom clients.
 */
export { PrismaVodRepository, vodRepository } from './vod-repository.js';
export { PrismaUserRepository, userRepository } from './user-repository.js';
export { PrismaCollectorRepository, collectorRepository } from './collector-repository.js';
export { PrismaPlanRepository, planRepository } from './plan-repository.js';
export { PrismaSettingRepository, settingRepository } from './setting-repository.js';
