/**
 * SettingRepository contract.
 *
 * Global KV configuration. See docs/04-data-model.md §8.2.
 *
 * Mutations should publish a Redis "setting:reload" event so all worker /
 * realtime processes can refresh in-memory caches. The Redis call lives in
 * the implementation, NOT in this interface.
 */

export type SettingKey = string;
export type SettingCategory = 'site' | 'auth' | 'billing' | 'seo' | 'ad' | 'community' | string;

export interface SettingRecord {
  key: SettingKey;
  value: unknown;
  category: SettingCategory;
  description: string | null;
  updatedAt: Date;
}

export interface SettingRepository {
  get<T = unknown>(key: SettingKey): Promise<T | null>;
  getMany<T = unknown>(keys: SettingKey[]): Promise<Record<string, T>>;
  list(category?: SettingCategory): Promise<SettingRecord[]>;
  set(
    key: SettingKey,
    value: unknown,
    opts?: { category?: SettingCategory; description?: string },
  ): Promise<void>;
  delete(key: SettingKey): Promise<void>;
}
