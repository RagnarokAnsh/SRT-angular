import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { CatalogText } from '@core/catalog/catalog-text';
import type { Domain } from '@core/models/competency';
import type { AreaLevel, UnitLevel } from '@core/models/dashboard';

import type { AreaView, UnitView } from '../model/area-model';
import { percent } from '../model/levels';
import { LevelShare } from '../parts/level-share';
import { CHANGE_LEGEND, Legend, type LegendItem, SHARE_LEGEND } from '../parts/legend';
import { SkillThumb } from '../parts/skill-thumb';
import { GapHeatmap } from './gap-heatmap';

/**
 * How the whole area is doing: the skills with the most results at Beginning, the
 * session-by-session trend (assessed, shares at Beginning and at School Ready), and where the
 * gaps are, unit by unit.
 */
@Component({
  selector: 'app-progress-tab',
  imports: [TranslocoPipe, LevelShare, SkillThumb, GapHeatmap, Legend],
  template: `
    @let v = view();
    <app-legend [items]="legend" />
    <div class="layout">
      @if (v.weakest.length) {
        <section class="block" aria-labelledby="weakest-title">
          <h2 class="block__title with-hint" id="weakest-title">
            {{ 'dashboard.area.weakest.' + areaLevel() | transloco }}
            <span class="hint">
              @if (v.chosen.from === null) {
                {{ 'dashboard.area.weakest.hintOne' | transloco: { to: v.chosen.to } }}
              } @else {
                {{
                  'dashboard.area.weakest.hint'
                    | transloco: { from: v.chosen.from, to: v.chosen.to }
                }}
              }
            </span>
          </h2>
          <ul class="weak">
            @for (skill of v.weakest; track skill.competency.id) {
              <li class="weak__item">
                <app-skill-thumb
                  [competency]="skill.competency"
                  [domain]="skill.domain"
                  [size]="28"
                />
                <span class="weak__name">{{ catalog.competencyName(skill.competency) }}</span>
                <app-level-share
                  level="beginning"
                  [value]="skill.beginning.to"
                  [from]="skill.beginning.from"
                />
              </li>
            }
          </ul>
        </section>
      }

      <section class="block" aria-labelledby="trend-title">
        <h2 class="block__title" id="trend-title">
          {{ 'dashboard.area.trends.title' | transloco }}
        </h2>
        <div class="table-wrap">
          <table class="trend">
            <thead>
              <tr>
                <td></td>
                @for (row of v.trends; track row.session) {
                  <th scope="col" [class.is-chosen]="chosen().includes(row.session)">
                    {{ 'dashboard.sessionShort' | transloco: { n: row.session } }}
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{{ 'dashboard.area.trends.assessed' | transloco }}</th>
                @for (row of v.trends; track row.session) {
                  <td [class.is-chosen]="chosen().includes(row.session)">
                    {{ share(row.assessed, row.children) }}%
                  </td>
                }
              </tr>
              <tr>
                <th scope="row">{{ 'dashboard.area.trends.complete' | transloco }}</th>
                @for (row of v.trends; track row.session) {
                  <td [class.is-chosen]="chosen().includes(row.session)">
                    {{ share(row.complete, row.children) }}%
                  </td>
                }
              </tr>
              <tr>
                <th scope="row">{{ 'dashboard.area.trends.beginning' | transloco }}</th>
                @for (row of v.trends; track row.session) {
                  <td [class.is-chosen]="chosen().includes(row.session)">
                    <app-level-share level="beginning" [value]="row.beginning" />
                  </td>
                }
              </tr>
              <tr>
                <th scope="row">{{ 'dashboard.area.trends.schoolReady' | transloco }}</th>
                @for (row of v.trends; track row.session) {
                  <td [class.is-chosen]="chosen().includes(row.session)">
                    <app-level-share level="schoolReady" [value]="row.schoolReady" />
                  </td>
                }
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <section class="gaps" aria-labelledby="gaps-title">
      <h2 class="gaps__title with-hint" id="gaps-title">
        {{ 'dashboard.area.heat.title' | transloco }}
        <span class="hint">{{ 'dashboard.area.heat.intro' | transloco: { n: v.chosen.to } }}</span>
      </h2>
      <app-gap-heatmap
        [units]="v.units"
        [domains]="domains()"
        [area]="v.domains"
        [unitLevel]="unitLevel()"
        (open)="open.emit($event)"
      />
    </section>
  `,
  styles: `
    @use 'mixins' as *;

    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-3);

      @include up(md) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    // Side by side, the two cards are as tall as each other.
    .block {
      @include card;

      display: flex;
      flex-direction: column;
      padding: var(--space-3) var(--space-4);
    }
    // No weakest skills to name: the trends take the whole width.
    .block:only-child {
      grid-column: 1 / -1;
    }
    .block__title,
    .gaps__title {
      margin: 0 0 var(--space-2);
      font-size: var(--heading-card);
    }
    .with-hint {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .hint {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
      font-weight: 500;
    }
    // The skills spread over a card made taller by the trends beside it.
    .weak {
      display: grid;
      flex: 1 0 auto;
      align-content: space-evenly;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .weak__item {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    .weak__name {
      flex: 1 1 auto;
      min-width: 0;
      color: var(--color-text-strong);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    // Positioned, so anything placed absolutely in the cells scrolls and clips with the table.
    .table-wrap {
      position: relative;
      overflow-x: auto;
    }
    .trend {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--text-sm);
      font-variant-numeric: tabular-nums;

      th,
      td {
        padding: 6px 4px;
        border-top: 1px solid var(--color-border);
        text-align: center;
      }
      thead th,
      thead td {
        border-top: 0;
        color: var(--color-text-muted);
        font-size: var(--text-xs);
        font-weight: 700;
      }
      tbody th {
        color: var(--color-text);
        font-size: var(--text-xs);
        font-weight: 600;
        text-align: start;
      }
      .is-chosen {
        background: var(--color-primary-soft);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressTab {
  protected readonly catalog = inject(CatalogText);

  readonly view = input.required<AreaView>();
  readonly domains = input.required<readonly Domain[]>();
  readonly areaLevel = input.required<AreaLevel>();
  readonly unitLevel = input.required<UnitLevel>();
  /** The chosen sessions, highlighted in the trend. */
  readonly chosen = input.required<readonly number[]>();
  readonly open = output<UnitView>();

  protected readonly share = percent;
  protected readonly legend: readonly LegendItem[] = [
    ...SHARE_LEGEND,
    ...CHANGE_LEGEND,
    { label: 'dashboard.legendItems.chosen', pill: '', pillTint: 'var(--color-primary-soft)' },
  ];
}
