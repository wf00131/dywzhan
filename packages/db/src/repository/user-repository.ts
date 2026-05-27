/**
 * PrismaUserRepository · implementation of UserRepository.
 *
 * Soft delete: rewrites email to `deleted-<id>@nebula.local` to free the
 * original address, sets deletedAt. Comments / danmaku stay visible.
 */
import type {
  PaginatedResult,
  RoleId,
  UserCreateInput,
  UserId,
  UserListParams,
  UserProfile,
  UserRepository,
  UserUpdateInput,
} from '@nebula/shared/contracts';
import type { Prisma, User } from '@prisma/client';

import { prisma } from '../client.js';
import type { PrismaClient } from '../client.js';

const PROFILE_SELECT = {
  id: true,
  email: true,
  emailVerified: true,
  name: true,
  avatar: true,
  bio: true,
  roleId: true,
  banned: true,
  banReason: true,
  lastLoginAt: true,
  loginCount: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

type ProfileRow = Pick<User, keyof typeof PROFILE_SELECT>;

function toProfile(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    emailVerified: row.emailVerified,
    name: row.name,
    avatar: row.avatar,
    bio: row.bio,
    roleId: row.roleId,
    banned: row.banned,
    banReason: row.banReason,
    lastLoginAt: row.lastLoginAt,
    loginCount: row.loginCount,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly db: PrismaClient = prisma) {}

  async byId(id: UserId): Promise<UserProfile | null> {
    const row = await this.db.user.findUnique({ where: { id }, select: PROFILE_SELECT });
    return row ? toProfile(row) : null;
  }

  async byEmail(email: string): Promise<UserProfile | null> {
    const row = await this.db.user.findUnique({
      where: { email: email.toLowerCase() },
      select: PROFILE_SELECT,
    });
    return row ? toProfile(row) : null;
  }

  async list(params: UserListParams = {}): Promise<PaginatedResult<UserProfile>> {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const where: Prisma.UserWhereInput = {};
    if (!params.includeDeleted) where.deletedAt = null;
    if (params.roleId) where.roleId = params.roleId;
    if (params.banned !== undefined) where.banned = params.banned;
    if (params.emailLike) where.email = { contains: params.emailLike.toLowerCase() };

    const [items, total] = await this.db.$transaction([
      this.db.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        select: PROFILE_SELECT,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.user.count({ where }),
    ]);

    return {
      items: items.map(toProfile),
      total,
      page,
      pageSize,
      hasMore: page * pageSize < total,
    };
  }

  async ensureByEmail(email: string, init: Partial<UserCreateInput> = {}): Promise<UserProfile> {
    const normalized = email.toLowerCase();
    const row = await this.db.user.upsert({
      where: { email: normalized },
      update: { emailVerified: new Date() },
      create: {
        email: normalized,
        emailVerified: new Date(),
        name: init.name ?? null,
        avatar: init.avatar ?? null,
        roleId: init.roleId ?? 'user',
      },
      select: PROFILE_SELECT,
    });
    return toProfile(row);
  }

  async create(input: UserCreateInput): Promise<UserProfile> {
    const row = await this.db.user.create({
      data: {
        email: input.email.toLowerCase(),
        name: input.name ?? null,
        avatar: input.avatar ?? null,
        roleId: input.roleId ?? 'user',
      },
      select: PROFILE_SELECT,
    });
    return toProfile(row);
  }

  async update(id: UserId, input: UserUpdateInput): Promise<UserProfile> {
    const row = await this.db.user.update({
      where: { id },
      data: input,
      select: PROFILE_SELECT,
    });
    return toProfile(row);
  }

  async setRole(id: UserId, roleId: RoleId): Promise<void> {
    await this.db.user.update({ where: { id }, data: { roleId } });
  }

  async ban(id: UserId, reason: string): Promise<void> {
    await this.db.user.update({ where: { id }, data: { banned: true, banReason: reason } });
  }

  async unban(id: UserId): Promise<void> {
    await this.db.user.update({ where: { id }, data: { banned: false, banReason: null } });
  }

  async recordLogin(id: UserId, ip?: string | null): Promise<void> {
    await this.db.user.update({
      where: { id },
      data: {
        lastLoginAt: new Date(),
        lastLoginIp: ip ?? null,
        loginCount: { increment: 1 },
      },
    });
  }

  async softDelete(id: UserId): Promise<void> {
    await this.db.user.update({
      where: { id },
      data: {
        email: `deleted-${id}@nebula.local`,
        name: '已注销用户',
        avatar: null,
        bio: null,
        deletedAt: new Date(),
      },
    });
  }
}

export const userRepository: UserRepository = new PrismaUserRepository();
