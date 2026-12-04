import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';

import { searchable } from '@core/util/text';
import { TextField } from '@shared/forms/text-field';
import { PluralPipe } from '@shared/pipes/plural-pipe';

import type { ChildRow } from '../model/center-model';
import type { SessionSelection } from '../model/sessions';
import { CHANGE_LEGEND, Legend, type LegendItem, levelLegend } from '../parts/legend';
import { ChangeTally, LevelTally } from '../parts/level-tally';

export const CHILD_FILTERS = ['help', 'better', 'all', 'pending'] as const;
export type ChildFilter = (typeof CHILD_FILTERS)[number];

/** The search field appears from this many children on. */
const SEARCH_FROM = 9;

/**
 * Every child in a compact row: how many of their skills are at each level in the last chosen
 * session, how many went up or down, whether they need help and how many skills are still to
 * assess. Filtered to those who need help by default. For workers, a child with skills still
 * to assess has a button that opens their details at those skills, to choose one to assess.
 */
@Component({
  selector: 'app-children-tab',
  imports: [
    MatButtonModule,
    MatIconModule,
    TranslocoPipe,
    PluralPipe,
    Legend,
    TextField,
    LevelTally,
    ChangeTally,
  ],
  template: `
    <div class="tools">
      <div
        class="chips"
        role="group"
        [attr.aria-label]="'dashboard.children.filterLabel' | transloco"
      >
        @for (option of filters(); track option.id) {
          <button
            type="button"
            class="chip"
            [attr.data-filter]="option.id"
            [attr.aria-pressed]="filter() === option.id"
            (click)="filter.set(option.id)"
          >
            @if (option.icon) {
              <mat-icon [svgIcon]="option.icon" aria-hidden="true" />
            }
            {{ option.label | transloco }}
            <span class="chip__count">{{ option.count ?? '–' }}</span>
          </button>
        }
      </div>
      @if (rows().length >= searchFrom) {
        <button
          mat-icon-button
          type="button"
          [attr.aria-label]="'dashboard.children.search' | transloco"
          [attr.aria-pressed]="searching()"
          (click)="toggleSearch()"
        >
          <mat-icon svgIcon="search" aria-hidden="true" />
        </button>
      }
    </div>
    @if (searching()) {
      <app-text-field
        class="search"
        type="search"
        icon="search"
        hideLabel
        [label]="'dashboard.children.search' | transloco"
        [placeholder]="'dashboard.children.search' | transloco"
        [(value)]="query"
      />
    }

    @if (filter() === 'help') {
      <p class="hint">{{ 'dashboard.children.helpHint' | transloco }}</p>
    } @else if (filter() === 'better' && chosen().from !== null) {
      <p class="hint">
        {{ 'dashboard.children.betterHint' | transloco: { from: chosen().from, to: chosen().to } }}
      </p>
    }
    <app-legend class="legend" [items]="legend" />

    <ul class="list">
      @for (row of visible(); track row.child.id) {
        <li class="item">
          <button type="button" class="row" (click)="open.emit(row.child.id)">
            <span class="row__main">
              <span class="row__name">{{ row.child.name }}</span>
              <span class="row__meta">
                @if (row.assessed) {
                  <app-level-tally [counts]="row.levels" [session]="chosen().to" />
                }
                @if (row.focus) {
                  <span class="meta meta--help">
                    <mat-icon svgIcon="help" aria-hidden="true" />
                    {{ 'dashboard.help.skillCount' | plural: row.needHelp }}
                  </span>
                }
                @if (row.status !== 'complete') {
                  <span class="meta meta--pending">
                    <mat-icon svgIcon="pending" aria-hidden="true" />
                    {{ row.assessed }}/{{ row.total }}
                  </span>
                }
                @if (row.changes; as changes) {
                  <app-change-tally class="meta" [changes]="changes" />
                }
              </span>
            </span>
            <mat-icon class="row__go" svgIcon="chevron-right" aria-hidden="true" />
          </button>
          @if (canAssess() && row.status !== 'complete') {
            <button
              mat-stroked-button
              type="button"
              class="assess"
              [attr.aria-label]="
                'dashboard.children.assessLabel' | transloco: { name: row.child.name }
              "
              (click)="assess.emit(row.child.id)"
            >
              {{ 'dashboard.children.assess' | transloco }}
            </button>
          }
        </li>
      } @empty {
        <li class="empty">
          @if (filter() === 'help' && !query()) {
            <mat-icon svgIcon="check-circle" aria-hidden="true" />
            {{ 'dashboard.help.empty' | transloco }}
          } @else if (filter() === 'better' && chosen().from === null) {
            {{ 'dashboard.children.betterNeedsTwo' | transloco }}
          } @else if (filter() === 'better' && !query()) {
            {{ 'dashboard.children.betterEmpty' | transloco }}
          } @else {
            {{ 'dashboard.children.noMatch' | transloco }}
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
    .tools {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      margin-bottom: var(--space-2);
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: 36px;
      padding: 0 10px;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-pill);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      font-size: var(--text-sm);
      font-weight: 600;
      cursor: pointer;

      mat-icon {
        width: 16px;
        height: 16px;
      }
      &[data-filter='help'] mat-icon {
        color: var(--color-danger);
      }
      &[data-filter='pending'] mat-icon {
        color: var(--color-warning);
      }
      &[data-filter='better'] mat-icon {
        color: var(--color-success);
      }
      &[aria-pressed='true'] {
        border-color: var(--color-primary);
        background: var(--color-primary-soft);
        color: var(--color-on-primary-soft);
      }
    }
    .chip__count {
      min-width: 20px;
      padding: 0 5px;
      border-radius: var(--radius-pill);
      background: var(--color-surface-sunken);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
    .search {
      width: 100%;
      margin-bottom: var(--space-2);
    }
    .hint {
      margin: 0 0 var(--space-2);
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }
    .legend {
      margin-bottom: var(--space-2);
    }
    .list {
      @include card;

      margin: 0;
      padding: 0;
      overflow: hidden;
      list-style: none;
    }
    li + li {
      border-top: 1px solid var(--color-border);
    }
    .item {
      display: flex;
      align-items: center;
    }
    .assess {
      flex: none;
      margin-inline-end: var(--space-3);

      // On phones the button stays small, so the name keeps the room.
      @include down(sm) {
        min-width: 0;
        margin-inline-end: var(--space-2);
        padding-inline: 12px;
      }
    }
    .item:has(.assess) .row {
      @include down(sm) {
        gap: var(--space-2);
        padding-inline-end: 4px;
      }
    }
    .row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 20px;
      align-items: center;
      flex: 1;
      gap: var(--space-3);
      min-width: 0;
      min-height: 56px;
      padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;

      &:hover {
        background: var(--color-surface-muted);
      }
    }
    .row__main {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .row__name {
      overflow: hidden;
      color: var(--color-text-strong);
      font-weight: 700;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .row__meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px var(--space-3);
      margin-top: 2px;
    }
    .meta {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      color: var(--color-text-muted);
      font-size: var(--text-xs);
      font-weight: 600;

      mat-icon {
        width: 14px;
        height: 14px;
      }
    }
    .meta--help {
      color: var(--color-danger);
    }
    .meta--pending {
      color: var(--color-warning);
    }
    .row__go {
      width: 20px;
      height: 20px;
      color: var(--color-text-muted);
    }
    .empty {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-2);
      padding: var(--space-6) var(--space-4);
      color: var(--color-text-muted);
      text-align: center;

      mat-icon {
        color: var(--color-success);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChildrenTab {
  readonly rows = input.required<ChildRow[]>();
  readonly chosen = input.required<SessionSelection>();
  readonly filter = model<ChildFilter>('help');
  /** Whether rows offer to assess the child (the centre's own worker). */
  readonly canAssess = input(false);
  readonly open = output<number>();
  /** A child's details, at the skills still to assess. */
  readonly assess = output<number>();

  protected readonly searching = signal(false);
  protected readonly query = signal('');
  protected readonly searchFrom = SEARCH_FROM;
  protected readonly legend: readonly LegendItem[] = [
    ...levelLegend(),
    {
      label: 'dashboard.legendItems.skillsAtLevel',
      pill: '3',
      pillTint: 'var(--color-surface-sunken)',
    },
    { label: 'dashboard.children.filter.help', icon: 'help', tone: 'danger' },
    { label: 'dashboard.legendItems.pending', icon: 'pending', tone: 'warning' },
    ...CHANGE_LEGEND,
  ];

  protected readonly filters = computed(() => {
    const rows = this.rows();
    return [
      {
        id: 'help' as const,
        label: 'dashboard.children.filter.help',
        icon: 'help',
        count: rows.filter((r) => r.focus).length,
      },
      // Got better since the first chosen assessment. With one assessment there is nothing to
      // compare: no count, and the list says to choose another (the chip stays, so it is found).
      {
        id: 'better' as const,
        label: 'dashboard.children.filter.better',
        icon: 'arrow-up',
        count: this.chosen().from === null ? null : rows.filter((r) => r.change === 'up').length,
      },
      { id: 'all' as const, label: 'dashboard.children.filter.all', icon: '', count: rows.length },
      {
        id: 'pending' as const,
        label: 'dashboard.children.filter.pending',
        icon: 'pending',
        count: rows.filter((r) => r.status !== 'complete').length,
      },
    ];
  });

  protected readonly visible = computed(() => {
    const query = searchable(this.query());
    const matches = (row: ChildRow) => !query || searchable(row.child.name).includes(query);
    switch (this.filter()) {
      case 'help':
        return this.rows()
          .filter((r) => r.focus && matches(r))
          .sort((a, b) => b.score - a.score || a.child.name.localeCompare(b.child.name));
      case 'better':
        return this.rows().filter((r) => r.change === 'up' && matches(r));
      case 'pending':
        return this.rows()
          .filter((r) => r.status !== 'complete' && matches(r))
          .sort((a, b) => a.assessed - b.assessed || a.child.name.localeCompare(b.child.name));
      default:
        return this.rows().filter(matches);
    }
  });

  protected toggleSearch(): void {
    this.searching.update((open) => !open);
    if (!this.searching()) this.query.set('');
  }
}
