/**
 * UserRepository contract.
 *
 * Aggregate root: User. See docs/04-data-model.md §4.
 *
 * Soft delete strategy: when a user requests deletion, email is rewritten to
 * `deleted-<cuid>@nebula.local` to free the original email and `deletedAt` is
 * set. Comments / danmaku remain visible but author becomes inert.
 */
import type { PaginatedResult, PaginationOffset } from './common.js';

export type UserId = string;
export type RoleId = string;

export interface UserProfile {
  id: UserId;
  email: string;
  emailVerified: Date | null;
  name: string | null;
  avatar: string | null;
  bio: string | null;
  roleId: RoleId;
  banned: boolean;
  banReason: string | null;
  lastLoginAt: Date | null;
  loginCount: number;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserCreateInput {
  email: string;
  name?: string | null;
  avatar?: string | null;
  roleId?: RoleId;
}

export interface UserUpdateInput {
  name?: string | null;
  avatar?: string | null;
  bio?: string | null;
  roleId?: RoleId;
}

export interface UserListParams extends PaginationOffset {
  roleId?: RoleId;
  banned?: boolean;
  emailLike?: string;
  includeDeleted?: boolean;
}

export interface UserRepository {
  byId(id: UserId): Promise<UserProfile | null>;
  byEmail(email: string): Promise<UserProfile | null>;
  list(params?: UserListParams): Promise<PaginatedResult<UserProfile>>;

  /**
   * Idempotent upsert by email — returns existing user or creates a new one.
   * Used by the magic-code login flow on first verify.
   */
  ensureByEmail(email: string, init?: Partial<UserCreateInput>): Promise<UserProfile>;

  create(input: UserCreateInput): Promise<UserProfile>;
  update(id: UserId, input: UserUpdateInput): Promise<UserProfile>;

  setRole(id: UserId, roleId: RoleId, actorId?: UserId): Promise<void>;
  ban(id: UserId, reason: string, actorId?: UserId): Promise<void>;
  unban(id: UserId, actorId?: UserId): Promise<void>;

  recordLogin(id: UserId, ip?: string | null): Promise<void>;

  softDelete(id: UserId): Promise<void>;
}
