import { Injectable } from '@angular/core';

export interface ListPage {
  index: number;
  size: number;
}

/**
 * The page and page size each list was left on, for this session: coming back to a list (after
 * editing one of its rows, say) shows the same page. Cleared when signing out.
 */
@Injectable({ providedIn: 'root' })
export class ListPages {
  private readonly pages = new Map<string, ListPage>();

  get(list: string): ListPage | undefined {
    return this.pages.get(list);
  }

  set(list: string, page: ListPage): void {
    this.pages.set(list, page);
  }

  clear(): void {
    this.pages.clear();
  }
}
