import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { TranslocoPipe } from '@jsverse/transloco';

import { CatalogText } from '@core/catalog/catalog-text';
import type { UnitLevel } from '@core/models/dashboard';
import { PluralPipe } from '@shared/pipes/plural-pipe';

import type { UnitView } from '../model/area-model';
import { LevelShare } from '../parts/level-share';
import { CHANGE_LEGEND, Legend, type LegendItem, SHARE_LEGEND } from '../parts/legend';

export type UnitFilter = 'support' | 'all';
type Sort = 'support' | 'beginning' | 'assessed' | 'name';

/** Gaps named per row before "+ more". */
const GAPS_SHOWN = 2;

/**
 * The area's centres (or sectors, projects, districts) in one compact list: the share of their
 * results at Beginning and at School Ready, the skills they're behind in (where mentoring is
 * needed), and how many children were assessed. Filtered to the ones that need support by
 * default; tapping one opens it.
 */
@Component({
  selector: 'app-units-tab',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    TranslocoPipe,
    PluralPipe,
    LevelShare,
    Legend,
  ],
  template: `
    <div class="tools">
      <div
        class="chips"
        role="group"
        [attr.aria-label]="'dashboard.children.filterLabel' | transloco"
      >
        <button
          type="button"
          class="chip chip--support"
          [attr.aria-pressed]="filter() === 'support'"
          (click)="filter.set('support')"
        >
          <mat-icon svgIcon="warning" aria-hidden="true" />
          {{ 'dashboard.area.filter.support' | transloco }}
          <span class="chip__count">{{ needSupport().length }}</span>
        </button>
        <button
          type="button"
          class="chip"
          [attr.aria-pressed]="filter() === 'all'"
          (click)="filter.set('all')"
        >
          {{ 'dashboard.area.filter.all' | transloco }}
          <span class="chip__count">{{ units().length }}</span>
        </button>
      </div>
      <button
        mat-icon-button
        type="button"
        [matMenuTriggerFor]="sortMenu"
        [attr.aria-label]="'dashboard.area.table.sort' | transloco"
      >
        <mat-icon svgIcon="sort" aria-hidden="true" />
      </button>
      <mat-menu #sortMenu="matMenu">
        @for (option of sorts; track option) {
          <button mat-menu-item type="button" (click)="sort.set(option)">
            <mat-icon [svgIcon]="sort() === option ? 'check' : 'circle'" aria-hidden="true" />
            {{ 'dashboard.area.table.sortBy.' + option | transloco }}
          </button>
        }
      </mat-menu>
    </div>
    @if (filter() === 'support') {
      <p class="hint">{{ 'dashboard.area.support.hint' | transloco }}</p>
    }
    <app-legend class="legend" [items]="legend" />

    <ul class="list">
      @for (view of visible(); track view.unit.name) {
        <li>
          <button type="button" class="row" (click)="open.emit(view)">
            <span class="row__top">
              <span class="row__name">
                {{ view.unit.name }}
                @if (view.needsSupport) {
                  <mat-icon class="row__flag" svgIcon="warning" aria-hidden="true" />
                  <span class="visually-hidden"
                    >({{ 'dashboard.area.filter.support' | transloco }})</span
                  >
                }
              </span>
              <span class="row__shares">
                <app-level-share
                  level="beginning"
                  [value]="view.beginning.to"
                  [from]="view.beginning.from"
                />
                <app-level-share
                  level="schoolReady"
                  [value]="view.schoolReady.to"
                  [from]="view.schoolReady.from"
                />
              </span>
            </span>
            @if (view.gaps.length) {
              <span class="row__gaps">
                @for (gap of view.gaps.slice(0, gapsShown); track gap.competency.id) {
                  <span class="gap" [attr.data-reason]="gap.reason">
                    @if (gap.reason === 'down') {
                      <mat-icon svgIcon="arrow-down" aria-hidden="true" />
                    }
                    {{ catalog.competencyShortName(gap.competency) }}
                  </span>
                }
                @if (view.gaps.length > gapsShown) {
                  <span class="gap gap--more">+{{ view.gaps.length - gapsShown }}</span>
                }
              </span>
            }
            <span class="row__meta">
              @if (unitLevel() !== 'center') {
                <span>{{ 'dashboard.area.centerCount' | plural: view.unit.centers }}</span>
                <span aria-hidden="true">·</span>
              }
              @if (view.unit.children) {
                <span [class.low]="view.coverage.low">
                  {{
                    'dashboard.area.assessedPercent' | transloco: { percent: view.coverage.percent }
                  }}
                </span>
              } @else {
                <span class="muted">{{ 'dashboard.area.noChildren' | transloco }}</span>
              }
            </span>
            <mat-icon class="row__go" svgIcon="chevron-right" aria-hidden="true" />
          </button>
        </li>
      } @empty {
        <li class="empty">
          <mat-icon svgIcon="check-circle" aria-hidden="true" />
          {{ 'dashboard.area.support.empty' | transloco }}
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
        color: var(--color-warning);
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
    .legend {
      margin-bottom: var(--space-2);
    }
    .hint {
      margin: 0 0 var(--space-2);
      color: var(--color-text-muted);
      font-size: var(--text-xs);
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
    .row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 20px;
      grid-template-areas:
        'top go'
        'gaps go'
        'meta go';
      align-items: center;
      gap: 2px var(--space-2);
      width: 100%;
      min-height: 60px;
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
    // A long name pushes the shares onto the next line (still at the end) instead of running
    // into them.
    .row__top {
      display: flex;
      flex-wrap: wrap;
      grid-area: top;
      align-items: center;
      justify-content: space-between;
      gap: 2px var(--space-2);
      min-width: 0;
    }
    .row__shares {
      display: inline-flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 4px var(--space-2);
      margin-inline-start: auto;
    }
    // A name with no spaces ("Dispur(Khanapara)") breaks rather than leaving the row.
    .row__name {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
      color: var(--color-text-strong);
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .row__flag {
      flex: none;
      width: 16px;
      height: 16px;
      color: var(--color-warning);
    }
    .row__gaps {
      display: flex;
      flex-wrap: wrap;
      grid-area: gaps;
      gap: 4px;
    }
    .gap {
      display: inline-flex;
      align-items: center;
      padding: 0 8px;
      border-radius: var(--radius-pill);
      background: var(--color-warning-soft);
      color: var(--color-on-warning-soft);
      font-size: var(--text-xs);
      font-weight: 600;
      line-height: 20px;

      mat-icon {
        width: 14px;
        height: 14px;
        color: var(--color-danger);
      }
      &[data-reason='down'] {
        background: var(--color-danger-soft);
        color: var(--color-danger);
      }
    }
    .gap--more {
      background: var(--color-surface-sunken);
      color: var(--color-text-muted);
    }
    .row__meta {
      display: flex;
      flex-wrap: wrap;
      grid-area: meta;
      gap: 0 var(--space-1);
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }
    .low {
      color: var(--color-warning);
      font-weight: 700;
    }
    .muted {
      color: var(--color-text-muted);
    }
    .row__go {
      grid-area: go;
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
export class UnitsTab {
  protected readonly catalog = inject(CatalogText);

  readonly units = input.required<UnitView[]>();
  readonly needSupport = input.required<UnitView[]>();
  readonly unitLevel = input.required<UnitLevel>();
  readonly filter = model<UnitFilter>('support');
  readonly open = output<UnitView>();

  protected readonly sort = signal<Sort>('support');
  protected readonly sorts: readonly Sort[] = ['support', 'beginning', 'assessed', 'name'];
  protected readonly gapsShown = GAPS_SHOWN;
  protected readonly legend: readonly LegendItem[] = [
    { label: 'dashboard.area.filter.support', icon: 'warning', tone: 'warning' },
    { label: 'dashboard.legendItems.gap', pill: '', pillTint: 'var(--color-warning-soft)' },
    { label: 'dashboard.legendItems.gapDown', icon: 'arrow-down', tone: 'danger' },
    ...SHARE_LEGEND,
    ...CHANGE_LEGEND,
  ];

  /** Units without children (a district not started yet) go last, whatever the order. */
  protected readonly visible = computed(() => {
    const list = this.filter() === 'support' ? [...this.needSupport()] : [...this.units()];
    const byName = (a: UnitView, b: UnitView) => a.unit.name.localeCompare(b.unit.name);
    const order: (a: UnitView, b: UnitView) => number = {
      beginning: (a: UnitView, b: UnitView) =>
        (b.beginning.to ?? -1) - (a.beginning.to ?? -1) || byName(a, b),
      assessed: (a: UnitView, b: UnitView) =>
        a.coverage.percent - b.coverage.percent || byName(a, b),
      name: byName,
      support: (a: UnitView, b: UnitView) => b.priority - a.priority || byName(a, b),
    }[this.sort()];
    return list.sort((a, b) => Number(!a.unit.children) - Number(!b.unit.children) || order(a, b));
  });
}
