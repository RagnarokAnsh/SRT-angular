import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';

/** One entry of a legend: a sample of the symbol, and what it means (a translation key). */
export interface LegendItem {
  label: string;
  params?: Record<string, unknown>;
  /** A level mark: text in a round chip on `tint`; `dashed` is the empty "not assessed" ring. */
  mark?: string;
  tint?: string;
  dashed?: boolean;
  /** An icon, coloured by tone (or `color`). */
  icon?: string;
  tone?: 'success' | 'danger' | 'warning' | 'muted';
  color?: string;
  /** A sample text in a tinted pill (a gap, an average level). */
  pill?: string;
  pillTint?: string;
  pillInk?: string;
  /** Draws the pill as an assessment slot: done (filled), next (dashed) or not yet (empty). */
  slot?: 'filled' | 'next' | 'empty';
  /** A sample bar in this colour. */
  bar?: string;
}

/**
 * What the symbols of a page mean, in one small box: a sample of each (a level mark, an icon,
 * a pill, a bar) with its name. Every dashboard tab that uses symbols shows one, and so does
 * the assessment list.
 */
@Component({
  selector: 'app-legend',
  imports: [MatIconModule, TranslocoPipe],
  template: `
    <ul class="legend" [attr.aria-label]="'common.legend' | transloco">
      @for (item of items(); track item.label) {
        <li class="item">
          @if (item.icon) {
            <mat-icon
              class="icon"
              [attr.data-tone]="item.tone"
              [style.color]="item.color"
              [svgIcon]="item.icon"
              aria-hidden="true"
            />
          } @else if (item.bar) {
            <span class="bar" [style.background]="item.bar" aria-hidden="true"></span>
          } @else if (item.pill !== undefined) {
            <span
              class="pill"
              [class.pill--slot]="!!item.slot"
              [attr.data-slot]="item.slot"
              [style.background]="item.pillTint"
              [style.color]="item.pillInk"
              aria-hidden="true"
              >{{ item.pill }}</span
            >
          } @else {
            <span
              class="mark"
              [class.mark--none]="item.dashed"
              [style.background]="item.tint"
              aria-hidden="true"
              >{{ item.mark }}</span
            >
          }
          {{ item.label | transloco: item.params }}
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px var(--space-3);
      margin: 0;
      padding: 6px var(--space-3);
      border-radius: var(--radius-md);
      background: var(--color-surface-muted);
      color: var(--color-text);
      font-size: var(--text-xs);
      font-weight: 600;
      list-style: none;
    }
    .item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: 22px;
    }
    .mark {
      display: inline-grid;
      flex: none;
      place-items: center;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      color: var(--level-text);
      font-size: 0.65rem;
      font-weight: 800;
    }
    .mark--none {
      border: 2px dotted var(--color-border-strong);
    }
    .icon {
      flex: none;
      width: 16px;
      height: 16px;
      color: var(--color-text-muted);

      &[data-tone='success'] {
        color: var(--color-success);
      }
      &[data-tone='danger'] {
        color: var(--color-danger);
      }
      &[data-tone='warning'] {
        color: var(--color-warning);
      }
    }
    .pill {
      flex: none;
      min-width: 22px;
      padding: 0 6px;
      border-radius: var(--radius-pill);
      font-size: 0.68rem;
      font-weight: 700;
      line-height: 18px;
    }
    .pill--slot {
      min-width: 20px;
      padding: 0 4px;
      border: 1px solid transparent;
      border-radius: 5px;
      color: var(--level-text);
      text-align: center;

      &[data-slot='next'] {
        border: 2px dashed var(--color-primary);
        color: var(--color-on-primary-soft);
        line-height: 16px;
      }
      &[data-slot='empty'] {
        border-color: var(--color-border);
        background: var(--color-surface);
        color: var(--color-text-muted);
      }
    }
    .bar {
      flex: none;
      width: 18px;
      height: 8px;
      border-radius: 4px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Legend {
  readonly items = input.required<readonly LegendItem[]>();
}
