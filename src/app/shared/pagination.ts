import { DOCUMENT } from '@angular/common';
import { type Signal, computed, effect, inject, signal, untracked } from '@angular/core';
import type { PageEvent } from '@angular/material/paginator';

import { ListPages } from '@core/lists/list-pages';

const PAGE_SIZE = 20;

export interface Pagination<T> {
  /** The rows of the current page. */
  items: Signal<T[]>;
  index: Signal<number>;
  size: Signal<number>;
  total: Signal<number>;
  /** Whether there is more than one page (otherwise the bar is hidden). */
  needed: Signal<boolean>;
  change(event: PageEvent): void;
}

/**
 * Splits a list into pages for a `mat-paginator`. The page is kept for the session under `list`
 * (see ListPages), clamped when rows go away, and goes back to the first page when `resetOn`
 * (the search text, a filter) changes. Call in an injection context.
 */
export function createPagination<T>(
  list: string,
  rows: Signal<T[]>,
  resetOn?: () => unknown,
): Pagination<T> {
  const pages = inject(ListPages);
  const document = inject(DOCUMENT);
  const saved = pages.get(list);
  const size = signal(saved?.size ?? PAGE_SIZE);
  const requested = signal(saved?.index ?? 0);

  const total = computed(() => rows().length);
  // A page past the end (rows deleted, or the list still loading) shows the last one; the
  // requested page itself is kept, so a list that is still loading opens on the saved page.
  const index = computed(() =>
    total() ? Math.min(requested(), Math.ceil(total() / size()) - 1) : 0,
  );
  const items = computed(() => rows().slice(index() * size(), (index() + 1) * size()));

  const save = () => pages.set(list, { index: requested(), size: size() });

  if (resetOn) {
    let first = true;
    effect(() => {
      resetOn();
      untracked(() => {
        if (first) {
          first = false;
          return;
        }
        requested.set(0);
        save();
      });
    });
  }

  return {
    items,
    index,
    size,
    total,
    needed: computed(() => total() > size()),
    change(event: PageEvent) {
      requested.set(event.pageIndex);
      size.set(event.pageSize);
      save();
      // The bar is under the list: show the new page from its top.
      document.defaultView?.scrollTo({ top: 0 });
    },
  };
}
