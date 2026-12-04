import { Injectable, type Provider, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { TranslocoService } from '@jsverse/transloco';

/** The paginator's labels in the active language. */
@Injectable()
export class TranslatedPaginatorIntl extends MatPaginatorIntl {
  private readonly transloco = inject(TranslocoService);

  constructor() {
    super();
    this.transloco
      .selectTranslation()
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.nextPageLabel = this.transloco.translate('paginator.next');
        this.previousPageLabel = this.transloco.translate('paginator.previous');
        this.changes.next();
      });
  }

  /** The page out of the pages, and the rows on it out of all rows: "Page 2/5 · 20/97 entries". */
  override getRangeLabel = (page: number, pageSize: number, length: number): string => {
    const pages = Math.max(1, Math.ceil(length / pageSize));
    const current = Math.min(page + 1, pages);
    const count = Math.max(0, Math.min(pageSize, length - (current - 1) * pageSize));
    return this.transloco.translate('paginator.range', {
      page: current,
      pages,
      count,
      total: length,
    });
  };
}

/**
 * For the components that show a paginator (in their `providers`): keeps the paginator code
 * out of the first download, which providing it app-wide would not.
 */
export const providePaginatorLabels = (): Provider => ({
  provide: MatPaginatorIntl,
  useClass: TranslatedPaginatorIntl,
});
