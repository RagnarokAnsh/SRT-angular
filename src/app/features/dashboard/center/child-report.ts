import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { CatalogText } from '@core/catalog/catalog-text';
import { domainColors } from '@core/catalog/framework';
import { SESSION_NUMBERS } from '@core/models/assessment';
import { AgePipe } from '@shared/pipes/age-pipe';
import { AppDatePipe } from '@shared/pipes/app-date-pipe';
import { CompetencyNamePipe } from '@shared/pipes/catalog-pipes';
import { initials } from '@shared/initials';

import type { ChildReport as Report, SupportReason } from '../model/center-model';
import type { SessionSelection } from '../model/sessions';
import { CHANGE_LEGEND, Legend, type LegendItem, levelLegend } from '../parts/legend';
import { ChangeTally, LevelTally } from '../parts/level-tally';
import { SkillThumb } from '../parts/skill-thumb';
import { STANDING_MARK, STANDING_TINT, standingLabelKey } from '../parts/standings';

const CHANGE_ICON = { up: 'arrow-up', same: 'arrow-right', down: 'arrow-down' } as const;
const REASON_ICON: Record<SupportReason, string> = { down: 'arrow-down', beginning: 'flag' };

/**
 * One child: how many of their skills are at each level per assessment, and every skill
 * assessment by assessment, in one card with a legend; then what is still to assess, and the
 * skills to work on.
 */
@Component({
  selector: 'app-child-report',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    TranslocoPipe,
    AgePipe,
    AppDatePipe,
    CompetencyNamePipe,
    SkillThumb,
    Legend,
    LevelTally,
    ChangeTally,
  ],
  template: `
    @let r = report();
    <button type="button" class="back" (click)="back.emit()">
      <mat-icon svgIcon="arrow-left" aria-hidden="true" />
      {{ 'dashboard.report.back' | transloco }}
    </button>

    <section class="report" aria-labelledby="report-name">
      <div class="head">
        <span class="avatar" aria-hidden="true">{{ initialsOf(r.child.name) }}</span>
        <div class="head__text">
          <h2 class="head__name" id="report-name">{{ r.child.name }}</h2>
          <p class="head__meta">
            @if (r.child.gender === 'Girl') {
              {{ 'children.gender.girl' | transloco }} ·
            } @else if (r.child.gender === 'Boy') {
              {{ 'children.gender.boy' | transloco }} ·
            }
            @if (r.child.dateOfBirth) {
              {{ r.child.dateOfBirth | age }}
            }
          </p>
          <!-- Their skills at each level in each chosen assessment, then how many went up
               and down from the first to the last. -->
          <p class="overall">
            @for (n of chosen().sessions; track n) {
              @if (r.levels[n - 1]; as counts) {
                <span class="overall__step">
                  <span class="overall__session" aria-hidden="true">{{
                    'dashboard.sessionShort' | transloco: { n }
                  }}</span>
                  <app-level-tally [counts]="counts" [session]="n" />
                </span>
              }
            }
            @if (r.changes; as changes) {
              <app-change-tally class="change" [changes]="changes" />
            }
          </p>
        </div>
      </div>

      <app-legend class="report__legend" [items]="legend" />

      <div class="table-wrap">
        <table class="grid">
          <caption class="visually-hidden">
            {{
              r.child.name
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col" class="grid__skill">
                {{ 'dashboard.table.competency' | transloco }}
              </th>
              @for (n of sessions; track n) {
                <th
                  scope="col"
                  class="grid__cell"
                  [class.is-chosen]="chosen().sessions.includes(n)"
                >
                  <span aria-hidden="true">{{ 'dashboard.sessionShort' | transloco: { n } }}</span>
                  <span class="visually-hidden">{{
                    'assessment.sessionN' | transloco: { n }
                  }}</span>
                </th>
              }
              <th scope="col" class="grid__cell">
                <span class="visually-hidden">{{ 'dashboard.report.change' | transloco }}</span>
              </th>
            </tr>
          </thead>
          @for (group of r.domains; track group.domain.id) {
            <tbody>
              <tr class="domain-row">
                <th
                  scope="colgroup"
                  [attr.colspan]="sessions.length + 2"
                  [style.--domain-color]="color(group.domain.slug)"
                >
                  {{ catalog.domainName(group.domain) }}
                </th>
              </tr>
              @for (item of group.items; track item.competency.id) {
                <tr>
                  <th scope="row" class="grid__skill">
                    {{ item.competency | competencyName }}
                    @if (item.support; as reason) {
                      <mat-icon
                        class="flag"
                        [attr.data-reason]="reason"
                        [svgIcon]="reasonIcon[reason]"
                        aria-hidden="true"
                      />
                      <span class="visually-hidden"
                        >({{ 'dashboard.help.reason.' + reason | transloco }})</span
                      >
                    }
                  </th>
                  @for (n of sessions; track n) {
                    @let result = item.sessions[n - 1];
                    @let standing = result ? (result.level ?? 'other') : 'none';
                    <td class="grid__cell" [class.is-chosen]="chosen().sessions.includes(n)">
                      <span
                        class="mark"
                        [class.mark--none]="standing === 'none'"
                        [style.background]="standing === 'none' ? null : tint[standing]"
                        [attr.title]="
                          (labelKey(standing) | transloco) +
                          (result?.date ? ' · ' + (result!.date | appDate) : '')
                        "
                        aria-hidden="true"
                        >{{ standing === 'none' ? '' : mark[standing] }}</span
                      >
                      <span class="visually-hidden">{{ labelKey(standing) | transloco }}</span>
                    </td>
                  }
                  <td class="grid__cell">
                    @if (item.change; as change) {
                      <mat-icon
                        class="trend"
                        [attr.data-change]="change"
                        [svgIcon]="changeIcon[change]"
                        aria-hidden="true"
                      />
                      <span class="visually-hidden">{{
                        'dashboard.change.short.' + change | transloco
                      }}</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          }
        </table>
      </div>
    </section>

    @if (r.pending.length) {
      <section class="block block--pending" aria-labelledby="report-pending">
        <h3 class="block__title" id="report-pending">
          <mat-icon svgIcon="pending" aria-hidden="true" />
          {{ 'dashboard.report.pending' | transloco: { n: chosen().to } }}
        </h3>
        <ul class="chips">
          @for (item of r.pending; track item.competency.id) {
            <li>
              @if (canAssess()) {
                <a
                  class="chip chip--link"
                  [routerLink]="['/competencies', item.competency.id, 'assess']"
                  [queryParams]="{ child: r.child.id, returnTo: router.url }"
                >
                  {{ item.competency | competencyName }}
                  <mat-icon svgIcon="chevron-right" aria-hidden="true" />
                </a>
              } @else {
                <span class="chip">{{ item.competency | competencyName }}</span>
              }
            </li>
          }
        </ul>
      </section>
    }

    @if (r.help.length) {
      <section class="block" aria-labelledby="report-help">
        <h3 class="block__title" id="report-help">
          <mat-icon svgIcon="help" aria-hidden="true" />
          {{ 'dashboard.report.helpTitle' | transloco }}
        </h3>
        <ul class="chips">
          @for (item of r.help; track item.competency.id) {
            <li>
              <span class="chip">
                <app-skill-thumb
                  [competency]="item.competency"
                  [domain]="item.domain"
                  [size]="24"
                />
                {{ item.competency | competencyName }}
                <mat-icon
                  class="chip__reason"
                  [attr.data-reason]="item.reason"
                  [svgIcon]="reasonIcon[item.reason]"
                  aria-hidden="true"
                />
                <span class="visually-hidden">{{
                  'dashboard.help.reason.' + item.reason | transloco
                }}</span>
              </span>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    @use 'mixins' as *;

    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }
    .back {
      display: inline-flex;
      align-self: flex-start;
      align-items: center;
      gap: var(--space-1);
      min-height: 40px;
      padding: 0 var(--space-2) 0 0;
      border: 0;
      background: none;
      color: var(--color-secondary-strong);
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    // The child and every skill, assessment by assessment, in one card.
    .report {
      @include card;

      overflow: hidden;
    }
    .head {
      display: flex;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
    }
    .report__legend {
      margin: 0 var(--space-3) var(--space-2);
    }
    .avatar {
      display: grid;
      flex: none;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--color-secondary-soft);
      color: var(--color-secondary-strong);
      font-weight: 800;
    }
    .head__text {
      min-width: 0;
    }
    .head__name {
      margin: 0;
      font-size: var(--heading-card);
    }
    .head__meta {
      margin: 0 0 var(--space-1);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    .overall {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px var(--space-2);
      margin: 0;
    }
    .overall__step {
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }
    .overall__session {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
      font-weight: 700;
    }
    .change {
      font-size: var(--text-sm);
    }
    .block {
      @include card;

      padding: var(--space-3) var(--space-4);
    }
    .block--pending {
      border-color: transparent;
      background: var(--color-warning-soft);
      box-shadow: none;
    }
    .block__title {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      margin: 0 0 var(--space-2);
      font-size: var(--heading-sub);

      mat-icon {
        width: 18px;
        height: 18px;
        color: var(--color-danger);
      }
    }
    .block--pending .block__title {
      color: var(--color-on-warning-soft);

      mat-icon {
        color: var(--color-warning);
      }
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 32px;
      padding: 2px 10px 2px 2px;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-pill);
      background: var(--color-surface);
      color: var(--color-text-strong);
      font-size: var(--text-sm);
      font-weight: 600;
      text-decoration: none;

      mat-icon {
        width: 16px;
        height: 16px;
      }
    }
    .block--pending .chip {
      padding-inline-start: 10px;
    }
    .chip--link:hover {
      border-color: var(--color-border-strong);
    }
    .chip__reason[data-reason='down'],
    .flag[data-reason='down'] {
      color: var(--color-danger);
    }
    .chip__reason[data-reason='beginning'],
    .flag[data-reason='beginning'] {
      color: var(--chart-level-beginning);
    }
    // Positioned, so the hidden labels in the cells scroll and clip with the table.
    .table-wrap {
      position: relative;
      overflow-x: auto;
      border-top: 1px solid var(--color-border);
    }
    .grid {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--text-sm);

      th,
      td {
        padding: 4px;
        border-top: 1px solid var(--color-border);
      }
      thead th {
        border-top: 0;
        color: var(--color-text-muted);
        font-size: var(--text-xs);
        font-weight: 700;
      }
    }
    .domain-row th {
      padding: 6px var(--space-3);
      border-inline-start: 4px solid var(--domain-color);
      background: var(--color-surface-muted);
      color: var(--color-text-strong);
      font-size: var(--text-xs);
      font-weight: 800;
      text-align: start;
    }
    .grid__skill {
      padding-inline-start: var(--space-3) !important;
      color: var(--color-text-strong);
      font-weight: 600;
      text-align: start;
    }
    .flag {
      width: 15px;
      height: 15px;
      vertical-align: -3px;
    }
    .grid__cell {
      width: 32px;
      text-align: center;

      &.is-chosen {
        background: var(--color-primary-soft);
      }
    }
    .mark {
      display: inline-grid;
      place-items: center;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      color: var(--level-text);
      font-size: 0.7rem;
      font-weight: 800;
      vertical-align: middle;
    }
    .mark--none {
      border: 2px dotted var(--color-border-strong);
    }
    .trend {
      width: 16px;
      height: 16px;
      color: var(--color-text-muted);
      vertical-align: middle;

      &[data-change='up'] {
        color: var(--color-success);
      }
      &[data-change='down'] {
        color: var(--color-danger);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChildReport {
  protected readonly catalog = inject(CatalogText);
  /** The assessment page comes back to this report once saved. */
  protected readonly router = inject(Router);

  readonly report = input.required<Report>();
  readonly chosen = input.required<SessionSelection>();
  /** Pending skills open their assessment with this child chosen (the centre's own worker). */
  readonly canAssess = input(false);
  readonly back = output<void>();

  protected readonly sessions = SESSION_NUMBERS;
  protected readonly tint = STANDING_TINT;
  protected readonly mark = STANDING_MARK;
  protected readonly labelKey = standingLabelKey;
  protected readonly changeIcon = CHANGE_ICON;
  protected readonly reasonIcon = REASON_ICON;
  protected readonly initialsOf = initials;
  protected readonly legend: readonly LegendItem[] = [
    ...levelLegend(true),
    ...CHANGE_LEGEND,
    { label: 'dashboard.help.reason.down', icon: REASON_ICON.down, tone: 'danger' },
    {
      label: 'dashboard.help.reason.beginning',
      icon: REASON_ICON.beginning,
      color: 'var(--chart-level-beginning)',
    },
    { label: 'dashboard.legendItems.chosen', pill: '', pillTint: 'var(--color-primary-soft)' },
  ];

  protected color(slug: string): string {
    return domainColors(slug).color;
  }
}
