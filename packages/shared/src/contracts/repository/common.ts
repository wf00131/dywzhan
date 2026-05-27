/**
 * Common types for Repository contracts.
 *
 * Pagination styles supported:
 *  - Offset (page + pageSize): admin lists, non-real-time queries.
 *  - Cursor (cursor + pageSize): infinite scroll, real-time feeds.
 *
 * Repositories choose the style appropriate for their hot query path.
 */

export interface PaginationOffset {
  page?: number; // 1-based
  pageSize?: number; // default 20
}

export interface PaginationCursor {
  cursor?: string;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  nextCursor?: string;
}

export interface SortParams<TField extends string = string> {
  sortBy?: TField;
  sortDir?: 'asc' | 'desc';
}
