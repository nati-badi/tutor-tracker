// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import {
  MIN_MORE_EXPANDER_ITEMS,
  MoreExpander,
  countMoreExpanderItems,
} from './more-expander';

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('MoreExpander', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('warns in dev when rendered with fewer than 3 children', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // 1 child -> warns
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <MoreExpander data-testid="one-item">
            <div>Field 1</div>
          </MoreExpander>
        </I18nProvider>,
      );
    });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0]?.[0]).toContain(
      String(MIN_MORE_EXPANDER_ITEMS),
    );
    expect(
      container
        .querySelector('[data-testid="one-item"]')
        ?.getAttribute('data-item-count'),
    ).toBe('1');

    warnSpy.mockClear();

    // 2 children -> warns
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <MoreExpander data-testid="two-items">
            <div>Field 1</div>
            <div>Field 2</div>
          </MoreExpander>
        </I18nProvider>,
      );
    });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(
      container
        .querySelector('[data-testid="two-items"]')
        ?.getAttribute('data-item-count'),
    ).toBe('2');
  });

  it('does not warn when rendered with 3 or more children', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <MoreExpander data-testid="four-items">
            <div>Field 1</div>
            <div>Field 2</div>
            <div>Field 3</div>
            <div>Field 4</div>
          </MoreExpander>
        </I18nProvider>,
      );
    });

    expect(warnSpy).not.toHaveBeenCalled();
    expect(
      container
        .querySelector('[data-testid="four-items"]')
        ?.getAttribute('data-item-count'),
    ).toBe('4');
    expect(countMoreExpanderItems([<div key="1" />, null, <div key="2" />, <div key="3" />])).toBe(3);
  });
});
