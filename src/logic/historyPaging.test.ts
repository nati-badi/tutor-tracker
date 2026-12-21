import { describe, expect, it } from 'vitest';
import { HISTORY_PAGE_SIZE, paginateHistory } from './historyPaging';

describe('historyPaging', () => {
  it('defaults to 30 rows per page and calculates remaining items', () => {
    const items = Array.from({ length: 75 }, (_, i) => i + 1);

    const page1 = paginateHistory(items, HISTORY_PAGE_SIZE);
    expect(page1.visibleItems).toHaveLength(30);
    expect(page1.visibleItems[0]).toBe(1);
    expect(page1.visibleItems[29]).toBe(30);
    expect(page1.hasMore).toBe(true);
    expect(page1.remainingCount).toBe(45);
    expect(page1.nextPageSize).toBe(30);

    const page2 = paginateHistory(items, HISTORY_PAGE_SIZE * 2);
    expect(page2.visibleItems).toHaveLength(60);
    expect(page2.hasMore).toBe(true);
    expect(page2.remainingCount).toBe(15);
    expect(page2.nextPageSize).toBe(15);

    const page3 = paginateHistory(items, HISTORY_PAGE_SIZE * 3);
    expect(page3.visibleItems).toHaveLength(75);
    expect(page3.hasMore).toBe(false);
    expect(page3.remainingCount).toBe(0);
    expect(page3.nextPageSize).toBe(0);
  });

  it('handles thousands of rows quickly', () => {
    const items = Array.from({ length: 5000 }, (_, i) => i);
    const page1 = paginateHistory(items, HISTORY_PAGE_SIZE);
    expect(page1.visibleItems).toHaveLength(30);
    expect(page1.remainingCount).toBe(4970);
    expect(page1.hasMore).toBe(true);
  });
});
