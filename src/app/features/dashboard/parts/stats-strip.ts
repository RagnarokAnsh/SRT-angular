import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export type StatTone = 'neutral' | 'success' | 'warning' | 'danger';

export interface Stat {
  id: string;
  label: string;
  value: string;
  /** A small note next to the value, e.g. "+0.4". */
  detail?: string;
  detailTone?: StatTone;
  tone?: StatTone;
  /** Tapping it does something (opens the matching list). */
  action?: boolean;
}

/**
 * The headline numbers in one compact card: the value big, what it counts small, side by
 * side, so a phone shows them all in one line (and slides, should they ever not fit).
 */
@Component({
  selector: 'app-stats-strip',
  template: `
    <ul class="strip">
      @for (stat of stats(); track stat.id) {
        <li class="cell">
          @if (stat.action) {
            <button
              type="button"
              class="stat stat--action"
              [attr.data-tone]="stat.tone"
              (click)="activate.emit(stat.id)"
            >
              <span class="stat__value">{{ stat.value }}</span>
              @if (stat.detail) {
                <span class="stat__detail" [attr.data-tone]="stat.detailTone">{{
                  stat.detail
                }}</span>
              }
              <span class="stat__label">{{ stat.label }}</span>
            </button>
          } @else {
            <div class="stat" [attr.data-tone]="stat.tone">
              <span class="stat__value">{{ stat.value }}</span>
              @if (stat.detail) {
                <span class="stat__detail" [attr.data-tone]="stat.detailTone">{{
                  stat.detail
                }}</span>
              }
              <span class="stat__label">{{ stat.label }}</span>
            </div>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    @use 'mixins' as *;

    :host {
      display: block;
    }
    // The cells share the width, but each is at least as wide as its number (a state's count
    // of children is long); when they don't all fit, the strip slides sideways instead of
    // squeezing them. Positioned, so it clips what it scrolls.
    .strip {
      @include card;

      position: relative;
      display: grid;
      grid-auto-columns: minmax(min-content, 1fr);
      grid-auto-flow: column;
      margin: 0;
      padding: 0;
      overflow-x: auto;
      overscroll-behavior-x: contain;
      scroll-snap-type: x proximity;
      scrollbar-width: none;
      list-style: none;

      &::-webkit-scrollbar {
        display: none;
      }
    }
    .cell {
      scroll-snap-align: start;
    }
    .cell + .cell {
      border-inline-start: 1px solid var(--color-border);
    }
    .stat {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0;
      width: 100%;
      min-width: 3.5rem;
      height: 100%;
      min-height: 64px;
      padding: var(--space-2) 2px;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: center;
    }
    .stat--action {
      cursor: pointer;

      &:hover {
        background: var(--color-surface-muted);
      }
    }
    .stat__value {
      color: var(--color-text-strong);
      font-size: var(--text-xl);
      font-variant-numeric: tabular-nums;
      font-weight: 800;
      line-height: 1.15;
      white-space: nowrap;

      @include up(sm) {
        font-size: var(--text-2xl);
      }
    }
    [data-tone='danger'] .stat__value {
      color: var(--color-danger);
    }
    [data-tone='warning'] .stat__value {
      color: var(--color-warning);
    }
    [data-tone='success'] .stat__value {
      color: var(--color-success);
    }
    .stat__detail {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
      font-variant-numeric: tabular-nums;
      font-weight: 700;
      line-height: 1.2;

      &[data-tone='success'] {
        color: var(--color-success);
      }
      &[data-tone='danger'] {
        color: var(--color-danger);
      }
    }
    .stat__label {
      margin-top: 2px;
      color: var(--color-text-muted);
      font-size: 0.7rem;
      font-weight: 600;
      line-height: 1.2;

      @include up(sm) {
        font-size: var(--text-xs);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatsStrip {
  readonly stats = input.required<Stat[]>();
  readonly activate = output<string>();
}
