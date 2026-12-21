export const HISTORY_PAGE_SIZE = 30;

export interface PaginatedResult<T> {
  visibleItems: T[];
  hasMore: boolean;
  remainingCount: number;
  nextPageSize: number;
}

/**
 * Slices a list of history entries into pages of `pageSize` (default 30)
 * without touching filtering or summary calculations.
 */
export function paginateHistory<T>(
  items: readonly T[],
  visibleCount: number,
  pageSize: number = HISTORY_PAGE_SIZE,
): PaginatedResult<T> {
  const safeCount = Math.max(0, Math.floor(visibleCount));
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const visibleItems = items.slice(0, safeCount);
  const remainingCount = Math.max(0, items.length - visibleItems.length);
  const hasMore = remainingCount > 0;
  const nextPageSize = Math.min(safePageSize, remainingCount);

  return {
    visibleItems,
    hasMore,
    remainingCount,
    nextPageSize,
  };
}
