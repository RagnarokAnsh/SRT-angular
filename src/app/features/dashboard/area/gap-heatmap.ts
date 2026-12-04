import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { CatalogText } from '@core/catalog/catalog-text';
import { domainColors } from '@core/catalog/framework';
import { LanguageService } from '@core/i18n/language';
import type { Domain } from '@core/models/competency';
import type { UnitLevel } from '@core/models/dashboard';

import type { DomainStat, UnitView } from '../model/area-model';
import { percent } from '../model/levels';
import { formatShare } from '../parts/level-share';
import { standingLabelKey } from '../parts/standings';

/**
 * A cell's shade by its share of results at Beginning: the first step it reaches, from the
 * top. `mix` is how much of the Beginning colour goes into the cell.
 */
const SHADES = [
  { from: 0.5, mix: 100 },
  { from: 0.25, mix: 65 },
  { from: 0.1, mix: 35 },
  { from: 0, mix: 0 },
] as const;

function shadeOf(share: number): string {
  const { mix } = SHADES.find((step) => share >= step.from)!;
  return mix
    ? `color-mix(in srgb, var(--level-beginning-soft) ${mix}%, var(--color-surface))`
    : 'var(--color-surface)';
}

interface Column {
  id: number;
  label: string;
  full: string;
  color: string;
}

interface Cell {
  text: string;
  tint: string;
  gap: boolean;
  down: boolean;
  title: string;
}

/**
 * Where the gaps are: one row per unit, one column per domain (or competency), each cell the
 * share of the unit's results at Beginning, darker the more there are, and gaps marked "!".
 */
@Component({
  selector: 'app-gap-heatmap',
  imports: [MatIconModule, TranslocoPipe],
  template: `
    <div class="bar">
      <div
        class="switch"
        role="group"
        [attr.aria-label]="'dashboard.area.heat.viewLabel' | transloco"
      >
        <button
          type="button"
          class="switch__button"
          [attr.aria-pressed]="mode() === 'domain'"
          (click)="mode.set('domain')"
        >
          {{ 'dashboard.area.heat.byDomain' | transloco }}
        </button>
        <button
          type="button"
          class="switch__button"
          [attr.aria-pressed]="mode() === 'skill'"
          (click)="mode.set('skill')"
        >
          {{ 'dashboard.area.heat.bySkill' | transloco }}
        </button>
      </div>
      <ul class="key" [attr.aria-label]="'common.legend' | transloco">
        <li class="key__title">{{ beginningLabel | transloco }}:</li>
        @for (step of key(); track step.label) {
          <li>
            <span class="key__swatch" [style.background]="step.shade" aria-hidden="true"></span>
            {{ step.label }}
          </li>
        }
        <li>
          <span class="key__swatch key__swatch--gap" aria-hidden="true">!</span>
          {{ 'dashboard.area.heat.gap' | transloco }}
        </li>
      </ul>
    </div>

    <div
      class="scroll"
      tabindex="0"
      role="region"
      [attr.aria-label]="'dashboard.area.heat.title' | transloco"
    >
      <table class="heat" [class.heat--skills]="mode() === 'skill'">
        <thead>
          <tr>
            <th scope="col" class="sticky corner">
              {{ 'dashboard.area.unit.' + unitLevel() | transloco }}
            </th>
            @for (col of columns(); track col.id) {
              <th
                scope="col"
                class="col"
                [style.--domain-color]="col.color"
                [attr.title]="col.full"
              >
                <span class="col__label" aria-hidden="true">{{ col.label }}</span>
                <span class="visually-hidden">{{ col.full }}</span>
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.view.unit.name) {
            <tr>
              <th scope="row" class="sticky">
                <button type="button" class="name" (click)="open.emit(row.view)">
                  {{ row.view.unit.name }}
                </button>
              </th>
              @for (cell of row.cells; track $index) {
                <td
                  class="cell"
                  [class.cell--gap]="cell.gap"
                  [style.background]="cell.tint"
                  [attr.title]="cell.title"
                >
                  {{ cell.text }}
                  @if (cell.gap) {
                    <span class="flag" [class.flag--down]="cell.down" aria-hidden="true">!</span>
                    <span class="visually-hidden">{{ 'dashboard.area.heat.gap' | transloco }}</span>
                  }
                </td>
              }
            </tr>
          }
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" class="sticky">{{ 'dashboard.area.heat.total' | transloco }}</th>
            @for (cell of totalCells(); track $index) {
              <td class="cell" [style.background]="cell.tint" [attr.title]="cell.title">
                {{ cell.text }}
              </td>
            }
          </tr>
        </tfoot>
      </table>
    </div>
  `,
  styles: `
    @use 'mixins' as *;

    :host {
      display: block;
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin-bottom: var(--space-3);
    }
    .switch {
      display: inline-flex;
      padding: 3px;
      border-radius: var(--radius-pill);
      background: var(--color-surface-sunken);
    }
    .switch__button {
      min-height: 40px;
      padding: 0 var(--space-4);
      border: 0;
      border-radius: var(--radius-pill);
      background: transparent;
      color: var(--color-text);
      font: inherit;
      font-weight: 600;
      cursor: pointer;

      &[aria-pressed='true'] {
        background: var(--color-surface);
        box-shadow: var(--shadow-1);
        color: var(--color-text-strong);
      }
    }
    .key {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
      margin: 0;
      padding: 0;
      font-size: var(--text-sm);
      list-style: none;

      li {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
    }
    .key__title {
      color: var(--color-text-muted);
      font-weight: 600;
    }
    .key__swatch {
      display: inline-grid;
      place-items: center;
      width: 20px;
      height: 20px;
      border: 1px solid var(--color-border);
      border-radius: 4px;
      color: var(--level-text);
      font-size: 0.7rem;
      font-weight: 700;
    }
    .key__swatch--gap {
      border: 2px solid var(--color-danger);
      color: var(--color-danger);
    }
    // Positioned, so the hidden column names (placed absolutely) scroll and clip with the table:
    // otherwise they reach past the screen and a phone lets the whole page slide sideways.
    .scroll {
      @include card;

      position: relative;
      overflow-x: auto;
    }
    .heat {
      min-width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      font-size: var(--text-sm);
    }
    .sticky {
      position: sticky;
      inset-inline-start: 0;
      z-index: 1;
      min-width: 128px;
      max-width: 170px;
      padding: 0 var(--space-2) 0 var(--space-3);
      border-bottom: 1px solid var(--color-border);
      background: var(--color-surface);
      box-shadow: 1px 0 0 var(--color-border);
      text-align: start;
    }
    .corner {
      color: var(--color-text-muted);
      font-weight: 600;
      vertical-align: bottom;
      padding-bottom: var(--space-2);
    }
    .name {
      display: block;
      width: 100%;
      min-height: 40px;
      padding: 0;
      overflow: hidden;
      border: 0;
      background: none;
      color: var(--color-text-strong);
      font: inherit;
      font-weight: 600;
      text-align: start;
      text-overflow: ellipsis;
      white-space: nowrap;
      cursor: pointer;

      &:hover {
        text-decoration: underline;
      }
    }
    .col {
      height: 128px;
      padding: var(--space-2) 2px;
      border-top: 4px solid var(--domain-color);
      border-bottom: 1px solid var(--color-border);
      color: var(--color-text);
      font-weight: 600;
      vertical-align: bottom;
    }
    .heat--skills .col {
      height: 150px;
    }
    .col__label {
      display: inline-block;
      max-height: 140px;
      overflow: hidden;
      font-size: var(--text-xs);
      line-height: 1.2;
      text-overflow: ellipsis;
      white-space: nowrap;
      writing-mode: vertical-rl;
      transform: rotate(180deg);
    }
    .cell {
      position: relative;
      min-width: 44px;
      height: 40px;
      border-bottom: 1px solid var(--color-surface);
      border-inline-start: 1px solid var(--color-surface);
      color: var(--level-text);
      font-variant-numeric: tabular-nums;
      font-weight: 700;
      text-align: center;
    }
    .heat--skills .cell {
      min-width: 38px;
    }
    .cell--gap {
      box-shadow: inset 0 0 0 2px var(--color-danger);
    }
    .flag {
      position: absolute;
      top: 1px;
      inset-inline-end: 3px;
      color: var(--color-danger);
      font-size: 0.7rem;
      font-weight: 800;
    }
    tfoot th,
    tfoot .cell {
      border-top: 2px solid var(--color-border-strong);
      font-weight: 700;
    }
    tfoot th {
      height: 40px;
      color: var(--color-text-strong);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GapHeatmap {
  private readonly catalog = inject(CatalogText);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);

  readonly units = input.required<UnitView[]>();
  readonly domains = input.required<readonly Domain[]>();
  /** The whole area, for the bottom row. */
  readonly area = input.required<DomainStat[]>();
  readonly unitLevel = input.required<UnitLevel>();
  readonly open = output<UnitView>();

  protected readonly mode = signal<'domain' | 'skill'>('domain');
  protected readonly beginningLabel = standingLabelKey('beginning');

  /** The shades, lightest first: "under 10%", "10–25%", "25–50%", "50% or more". */
  protected readonly key = computed(() => {
    this.language.current();
    const steps = [...SHADES].reverse();
    return steps.map((step, i) => {
      const from = percent(step.from, 1);
      const next = steps[i + 1];
      const label = !from
        ? this.transloco.translate('dashboard.area.heat.under', { n: percent(next.from, 1) })
        : next
          ? this.transloco.translate('dashboard.area.heat.range', {
              from,
              to: percent(next.from, 1),
            })
          : this.transloco.translate('dashboard.area.heat.atLeast', { n: from });
      return { label, shade: shadeOf(step.from) };
    });
  });

  protected readonly columns = computed<Column[]>(() => {
    this.language.current();
    const domains = this.domains();
    if (this.mode() === 'domain') {
      return domains.map((d) => ({
        id: d.id,
        label: this.catalog.domainShortName(d),
        full: this.catalog.domainName(d),
        color: domainColors(d.slug).color,
      }));
    }
    return domains.flatMap((d) =>
      d.competencies.map((c) => ({
        id: c.id,
        label: this.catalog.competencyShortName(c),
        full: this.catalog.competencyName(c),
        color: domainColors(d.slug).color,
      })),
    );
  });

  /** In the area's order, units without children (nothing to show yet) last. */
  protected readonly rows = computed(() => {
    const columns = this.columns();
    const byDomain = this.mode() === 'domain';
    const units = [...this.units()].sort(
      (a, b) => Number(!a.unit.children) - Number(!b.unit.children),
    );
    return units.map((view) => ({
      view,
      cells: columns.map((col): Cell => {
        const value = byDomain
          ? view.domains.get(col.id)?.to
          : view.skills.get(col.id)?.beginning.to;
        const gaps = view.gaps.filter((g) =>
          byDomain ? g.domain.id === col.id : g.competency.id === col.id,
        );
        return this.cell(
          value ?? null,
          `${view.unit.name} · ${col.full}`,
          gaps.length > 0,
          gaps.some((g) => g.reason === 'down'),
        );
      }),
    }));
  });

  protected readonly totalCells = computed(() => {
    const columns = this.columns();
    const stats = this.area();
    if (this.mode() === 'domain') {
      return columns.map((col) => {
        const stat = stats.find((s) => s.domain.id === col.id);
        return this.cell(stat?.beginning.to ?? null, col.full, false, false);
      });
    }
    const skills = stats.flatMap((s) => s.skills);
    return columns.map((col) => {
      const stat = skills.find((s) => s.competency.id === col.id);
      return this.cell(stat?.beginning.to ?? null, col.full, false, false);
    });
  });

  /** A cell: the share at Beginning (`value`, 0–1), shaded by it. */
  private cell(value: number | null, label: string, gap: boolean, down: boolean): Cell {
    if (value === null) {
      return { text: '–', tint: 'transparent', gap: false, down: false, title: label };
    }
    const text = formatShare(value);
    return {
      text,
      tint: shadeOf(value),
      gap,
      down,
      title: `${label}: ${this.transloco.translate('dashboard.share.at', {
        percent: text,
        level: this.transloco.translate(this.beginningLabel),
      })}`,
    };
  }
}
