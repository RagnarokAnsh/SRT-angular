import { NgTemplateOutlet } from '@angular/common';
import {
  CdkConnectedOverlay,
  type ConnectedPosition,
  createCloseScrollStrategy,
} from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { CatalogText } from '@core/catalog/catalog-text';
import { domainColors } from '@core/catalog/framework';
import { LanguageService } from '@core/i18n/language';
import { LEVELS } from '@core/models/level';
import { CompetencyNamePipe } from '@shared/pipes/catalog-pipes';
import { PluralPipe } from '@shared/pipes/plural-pipe';
import { Slider } from '@shared/ui/slider';

import type { CenterView, DomainRow, LevelRow, SkillBars } from '../model/center-model';
import { type Change, STANDINGS, type Standing, percent, totalOf } from '../model/levels';
import { CHANGE_LEGEND, Legend, type LegendItem, levelLegend } from '../parts/legend';
import { STANDING_COLOR, STANDING_MARK, STANDING_TINT, standingLabelKey } from '../parts/standings';

const CHANGE_ICON: Record<Change, string> = {
  up: 'arrow-up',
  down: 'arrow-down',
  same: 'arrow-right',
};

/** The bar whose numbers show, the level pointed at in it, and where its card goes. */
interface ActiveBar {
  row: SkillBars;
  bar: LevelRow;
  /** The bar before it in the row (the previous chosen assessment), to compare with. */
  before: LevelRow | null;
  level: Standing | null;
  /** Above the row's bars, at the part pointed at (viewport coordinates). */
  origin: { x: number; y: number; width: number; height: number };
}

function isLevel(standing: Standing): boolean {
  return LEVELS.some((level) => level === standing);
}

/** The card sits above the row's bars, so they stay in sight; below when there is no room. */
const CARD_POSITIONS: ConnectedPosition[] = [
  { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -8 },
  { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 8 },
];

/** How long the card stays once the pointer leaves the bars (moving between them: no flicker). */
const CLOSE_DELAY_MS = 120;

/** A count shows inside its part of a bar only when the part is wide enough for it. */
const VALUE_MIN_SHARE = 0.07;

/**
 * The centre at a glance. A card per chosen assessment with the children at each level on
 * average per skill, and an overall card: how many children there are, and how many got
 * better, stayed or got lower from the first chosen assessment to the last, on average per
 * skill. Then each domain by name, with pills that are the average of its skills' pills;
 * opened, its skills, each with a bar per chosen assessment with the children at each level,
 * and pills when some children got better or need help. The bars show no numbers until one is
 * pointed at or tapped: then a card lists that assessment's children per level against the
 * assessment before, and the level pointed at stands out in every bar of the row, with its
 * counts, so the assessments compare at a glance.
 */
@Component({
  selector: 'app-overview-tab',
  imports: [
    NgTemplateOutlet,
    CdkConnectedOverlay,
    MatIconModule,
    TranslocoPipe,
    CompetencyNamePipe,
    PluralPipe,
    Legend,
    Slider,
  ],
  template: `
    @let v = view();
    <section class="section" aria-labelledby="levels-title">
      <h2 class="section__title" id="levels-title">
        {{ 'dashboard.overview.averageByLevel' | transloco }}
      </h2>
      <p class="block__hint">{{ 'dashboard.overview.averageHint' | transloco }}</p>
      <app-legend [items]="levelsLegend" />
      <div class="cards">
        @if (v.glance.progress; as progress) {
          <article class="card card--overall" aria-labelledby="overall-title">
            <h3 class="card__title" id="overall-title">
              {{ 'dashboard.overview.overall' | transloco }}
              <span class="card__sub">{{
                'dashboard.sessions.compared' | transloco: { from: v.chosen.from, to: v.chosen.to }
              }}</span>
            </h3>
            <p class="card__total">
              {{ 'dashboard.overview.totalChildren' | transloco }}
              <span class="card__total-count">{{ v.glance.children }}</span>
            </p>
            <ul class="outcomes">
              @for (kind of changeKinds; track kind) {
                <li class="outcome" [attr.data-change]="kind">
                  <mat-icon [svgIcon]="changeIcon[kind]" aria-hidden="true" />
                  <span class="outcome__count">{{ progress[kind] }}</span>
                  <span class="outcome__label">{{
                    'dashboard.change.short.' + kind | transloco
                  }}</span>
                </li>
              }
            </ul>
            <p class="card__note">{{ 'dashboard.overview.overallHint' | transloco }}</p>
            <p class="card__note card__note--none">
              <span class="mark mark--none" aria-hidden="true"></span>
              {{ 'dashboard.overview.notBoth' | transloco }}: {{ progress.none }}
            </p>
          </article>
        }
        <!-- A card per chosen assessment: as many side by side as fit, the others a swipe away. -->
        <app-slider
          class="cards__sessions"
          [items]="v.levels"
          [label]="'dashboard.overview.averageByLevel' | transloco"
          minItemWidth="150"
          gap="8"
        >
          <ng-template let-row>
            <article class="card" [attr.aria-labelledby]="'assessment-' + row.session">
              <h3 class="card__title" [id]="'assessment-' + row.session">
                {{ 'dashboard.sessions.option' | transloco: { n: row.session } }}
              </h3>
              <p class="card__total">
                {{ 'dashboard.overview.assessed' | transloco }}
                <span class="card__total-count">{{ assessed(row.counts) }}</span>
              </p>
              <ul class="levels">
                @for (level of levels; track level) {
                  <li class="level">
                    <span class="mark" [style.background]="tint[level]" aria-hidden="true">{{
                      mark[level]
                    }}</span>
                    <span class="visually-hidden"
                      >{{ 'levels.' + level + '.label' | transloco }}:</span
                    >
                    <span class="track" aria-hidden="true">
                      @if (row.counts[level]) {
                        <span
                          class="fill"
                          [style.width.%]="share(row.counts[level], row.total)"
                          [style.background]="color[level]"
                        ></span>
                      }
                    </span>
                    <span class="count">{{ row.counts[level] }}</span>
                  </li>
                }
              </ul>
              @if (row.counts.other) {
                <p class="card__note card__note--other">
                  <span class="mark mark--other" aria-hidden="true"></span>
                  {{ 'dashboard.otherResult' | transloco }}: {{ row.counts.other }}
                </p>
              }
              <p class="card__note card__note--none">
                <span class="mark mark--none" aria-hidden="true"></span>
                {{ 'dashboard.notAssessed' | transloco }}: {{ row.counts.none }}
              </p>
            </article>
          </ng-template>
        </app-slider>
      </div>
    </section>

    <section class="block" aria-labelledby="domains-title">
      <h2 class="block__title" id="domains-title">
        {{ 'dashboard.overview.domains' | transloco }}
      </h2>
      <p class="block__hint">{{ 'dashboard.overview.domainsHint' | transloco }}</p>
      <app-legend [items]="domainsLegend()" />
      <ul class="domains">
        @for (domain of v.domains; track domain.domain.id) {
          @let open = opened().has(domain.domain.id);
          <li class="domain">
            <div class="summary" [style.--domain-color]="colorOf(domain)">
              <div class="head">
                <button
                  type="button"
                  class="head__toggle"
                  [attr.aria-expanded]="open"
                  [attr.aria-controls]="open ? 'skills-' + domain.domain.id : null"
                  (click)="toggle(domain.domain.id)"
                >
                  <span class="head__name">{{ catalog.domainShortName(domain.domain) }}</span>
                  <mat-icon
                    class="head__chevron"
                    [svgIcon]="open ? 'chevron-up' : 'chevron-down'"
                    aria-hidden="true"
                  />
                </button>
                <ng-container
                  *ngTemplateOutlet="signals; context: { $implicit: domain, averaged: true }"
                />
              </div>
            </div>
            @if (open) {
              <ul class="skills" [id]="'skills-' + domain.domain.id">
                @for (skill of domain.skills; track skill.competency.id) {
                  <li class="skill">
                    <div class="head">
                      <span class="head__name">{{ skill.competency | competencyName }}</span>
                      <ng-container *ngTemplateOutlet="signals; context: { $implicit: skill }" />
                    </div>
                    <ng-container *ngTemplateOutlet="bars; context: { $implicit: skill }" />
                  </li>
                }
              </ul>
            }
          </li>
        }
      </ul>
    </section>

    <!-- Some children got better since the first chosen assessment, some need help. A
         domain's pills (averaged) are the average of its skills'. -->
    <ng-template #signals let-row let-averaged="averaged">
      <span class="signals">
        @if (row.needHelp) {
          @let help =
            (averaged ? 'dashboard.domains.needHelpAverage' : 'dashboard.domains.needHelp')
              | plural: row.needHelp;
          <span class="signal" data-tone="danger" [attr.aria-label]="help">
            <mat-icon svgIcon="help" aria-hidden="true" />
            <span class="signal__count">{{ row.needHelp }}</span>
          </span>
        }
        @if (row.change?.up; as up) {
          @let better =
            (averaged ? 'dashboard.overview.betterAverage' : 'dashboard.overview.better')
              | plural: up : { n: view().chosen.from };
          <span class="signal" data-tone="success" [attr.aria-label]="better">
            <mat-icon svgIcon="arrow-up" aria-hidden="true" />
            <span class="signal__count">{{ up }}</span>
          </span>
        }
      </span>
    </ng-template>

    <!-- A bar per chosen assessment: the children at each level, in the level colours; grey:
         not assessed. Pointing at a colour (or tapping it) fades the other levels in every bar
         of the row and shows that level's counts in them; the card lists the numbers. -->
    <ng-template #bars let-row>
      @let focus = focusIn(row);
      <ul class="bars">
        @for (bar of row.bars; track bar.session; let i = $index) {
          @let current = isActive(row, bar);
          <li class="bars__row">
            <span class="bars__name" [class.is-active]="current" aria-hidden="true">{{
              'dashboard.sessionShort' | transloco: { n: bar.session }
            }}</span>
            <button
              type="button"
              class="bar"
              [class.is-active]="current"
              [attr.aria-label]="labelOf(bar)"
              (pointerover)="hover(row, bar, $event)"
              (pointerleave)="leave($event)"
              (click)="tap(row, bar, $event)"
              (focus)="focused(row, bar, $event)"
              (blur)="blurred(row, bar)"
            >
              <!-- The bars of a row draw themselves one after the other, in assessment order. -->
              <span class="bar__track" [style.animation-delay.ms]="i * 90">
                @for (part of parts; track part) {
                  @if (bar.counts[part]; as count) {
                    <span
                      class="bar__part"
                      [attr.data-part]="part"
                      [class.is-faded]="focus !== null && focus !== part"
                      [style.flex-basis.%]="(count / bar.total) * 100"
                      [style.background]="color[part]"
                    >
                      @if (focus === part && count / bar.total >= valueMinShare) {
                        <span class="bar__value">{{ count }}</span>
                      }
                    </span>
                  }
                }
              </span>
            </button>
          </li>
        }
      </ul>
    </ng-template>

    <!-- The numbers of the bar pointed at: one card for the whole tab, above the row's bars.
         Screen readers get the same numbers from each bar's label. -->
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="active()?.origin ?? noOrigin"
      [cdkConnectedOverlayOpen]="active() !== null"
      [cdkConnectedOverlayPositions]="cardPositions"
      [cdkConnectedOverlayScrollStrategy]="cardScroll"
      [cdkConnectedOverlayViewportMargin]="8"
      cdkConnectedOverlayPush
      cdkConnectedOverlayPanelClass="bar-card-pane"
      (overlayOutsideClick)="clickedOutside($event)"
      (detach)="close()"
    >
      @if (active(); as a) {
        <div
          class="bar-card"
          [class.is-compare]="a.before !== null"
          [class.has-focus]="a.level !== null"
          aria-hidden="true"
        >
          <p class="bar-card__head">
            <span class="bar-card__name">{{ nameOf(a.row) }}</span>
            <span class="bar-card__sub"
              >{{ 'dashboard.sessions.option' | transloco: { n: a.bar.session } }} ·
              {{ 'dashboard.help.childCount' | plural: a.bar.total }}</span
            >
          </p>
          @if (a.before; as before) {
            <p class="bar-card__cols">
              <span class="bar-card__from">{{
                'dashboard.sessionShort' | transloco: { n: before.session }
              }}</span>
              <span class="bar-card__to">{{
                'dashboard.sessionShort' | transloco: { n: a.bar.session }
              }}</span>
            </p>
          }
          @for (part of cardParts(a); track part) {
            <p
              class="bar-card__row"
              [class.is-level]="isLevel(part)"
              [class.is-focus]="a.level === part"
              [style.--row-tint]="tint[part]"
            >
              <span
                class="mark"
                [class.mark--none]="part === 'none'"
                [style.background]="part === 'none' ? null : tint[part]"
                >{{ part === 'none' ? '' : mark[part] }}</span
              >
              <span class="bar-card__label">{{ labelKey(part) | transloco }}</span>
              @if (a.before; as before) {
                <span class="bar-card__from">{{ before.counts[part] }}</span>
                <span class="bar-card__arrow">→</span>
              }
              <span class="bar-card__to">{{ a.bar.counts[part] }}</span>
            </p>
          }
        </div>
      }
    </ng-template>
  `,
  styles: `
    @use 'mixins' as *;

    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }
    .section {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }
    .section__title,
    .block__title {
      margin: 0;
      font-size: var(--heading-card);
    }

    // The overall card, then a card per chosen assessment in a row of its own that slides when
    // they don't all fit (two in view on a phone). Phones: the overall card across, the row
    // under it. Wider: side by side.
    .cards {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-2);

      @include up(md) {
        grid-template-columns: minmax(200px, 1fr) minmax(0, 3fr);
      }
    }
    // The assessment cards are as tall as the overall card beside them: the slider's row of
    // cards takes the spare height, its arrows and dots (on phones) stay their own size.
    .cards__sessions {
      display: grid;
      grid-template-rows: minmax(0, 1fr);
    }
    // No overall card (one assessment chosen): the row takes the whole width.
    .cards__sessions:only-child {
      grid-column: 1 / -1;
    }
    .card {
      @include card;

      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      min-width: 0;
      padding: var(--space-3);
    }
    .card__title {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 0 var(--space-2);
      margin: 0;
      font-size: var(--heading-sub);
    }
    .card__sub {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
      font-weight: 700;
    }
    .card__total {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-2);
      margin: 0;
      padding-bottom: var(--space-2);
      border-bottom: 1px solid var(--color-border);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .card__total-count {
      color: var(--color-text-strong);
      font-size: var(--text-lg);
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .card__note {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0;
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }
    // At the foot of the card, which may be as tall as the overall card.
    .card__note--other,
    .card__note--none {
      margin-top: auto;
      padding-top: var(--space-2);
      border-top: 1px solid var(--color-border);
    }
    .card__note--other + .card__note--none {
      margin-top: 0;
      padding-top: 0;
      border-top: 0;
    }
    .levels,
    .outcomes {
      display: grid;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    // A card as tall as the overall card spreads its levels over the spare height.
    .levels {
      flex: 1 0 auto;
      align-content: space-evenly;
    }
    .level {
      display: grid;
      grid-template-columns: 22px minmax(0, 1fr) 2rem;
      align-items: center;
      gap: var(--space-2);
    }
    .mark {
      display: inline-grid;
      place-items: center;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      color: var(--level-text);
      font-size: var(--text-xs);
      font-weight: 800;
    }
    .mark--none {
      width: 16px;
      height: 16px;
      border: 2px dotted var(--color-border-strong);
    }
    .mark--other {
      width: 16px;
      height: 16px;
      background: var(--chart-other);
    }
    .track {
      display: block;
      height: 10px;
      border-radius: 4px;
      background: var(--color-surface-sunken);
    }
    .fill {
      display: block;
      min-width: 4px;
      height: 100%;
      border-radius: 4px;
    }
    .count {
      color: var(--color-text-strong);
      font-variant-numeric: tabular-nums;
      font-weight: 800;
      text-align: end;
    }
    .outcomes {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .outcome {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: var(--space-2) 4px;
      border-radius: var(--radius-md);
      background: var(--color-surface-muted);
      color: var(--color-text-muted);

      mat-icon {
        width: 20px;
        height: 20px;
      }
      &[data-change='up'] {
        background: var(--color-success-soft);
        color: var(--color-success);
      }
      &[data-change='down'] {
        background: var(--color-danger-soft);
        color: var(--color-danger);
      }
    }
    .outcome__count {
      color: var(--color-text-strong);
      font-size: var(--text-xl);
      font-weight: 800;
      line-height: 1.1;
    }
    .outcome__label {
      font-size: var(--text-xs);
      font-weight: 700;
    }

    // Domains by name and pills; their skills with a bar per chosen assessment as well.
    .block {
      @include card;

      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-3) var(--space-4) var(--space-4);
    }
    .block__hint {
      margin: 0;
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }
    .domains,
    .skills,
    .bars {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .domain + .domain {
      border-top: 1px solid var(--color-border);
    }
    .summary,
    .skill {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: var(--space-2) 0 var(--space-3);
    }
    .summary {
      padding-block: var(--space-1, 4px);
    }
    .summary {
      padding-inline-start: var(--space-3);
      border-inline-start: 4px solid var(--domain-color);
    }
    .skills {
      margin-top: var(--space-1, 4px);
      margin-bottom: var(--space-2);
      margin-inline-start: var(--space-3);
      padding-inline-start: var(--space-4);
      border-inline-start: 2px solid var(--domain-color, var(--color-border));
      border-radius: 0 0 0 var(--radius-sm, 4px);
    }
    .skill {
      border-top: 1px solid var(--color-border);
    }

    // Name, icons, chevron. The icons' column is as wide as its pills (two counts don't fit a
    // fixed width), so a long name wraps before them instead of running under them. The pills
    // keep to the column's end, so a skill's line up with its domain's.
    .head {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto 20px;
      align-items: center;
      column-gap: var(--space-2);
      min-height: 32px;
    }
    // A domain's whole line opens it; the icons sit on top of it, in the middle column. The
    // button shares the line's columns, so its name ends where the icons begin.
    .head__toggle {
      display: grid;
      grid-row: 1;
      grid-column: 1 / -1;
      grid-template-columns: subgrid;
      align-items: center;
      column-gap: inherit;
      min-height: 44px;
      padding: 0;
      border: 0;
      border-radius: var(--radius-sm);
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    .head__name {
      grid-column: 1;
      min-width: 0;
      color: var(--color-text-strong);
      font-size: var(--text-sm);
      font-weight: 700;
      line-height: 1.25;
    }
    .skill .head__name {
      color: var(--color-text);
      font-weight: 600;
    }
    .head__chevron {
      grid-column: 3;
      width: 20px;
      height: 20px;
      color: var(--color-text-muted);
    }
    .signals {
      display: flex;
      grid-row: 1;
      grid-column: 2;
      justify-content: flex-end;
      align-items: center;
      gap: 6px;
      // A tap beside the icons still opens the domain.
      pointer-events: none;
    }
    .signal {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 2px 6px 2px 4px;
      border: 0;
      border-radius: 999px;
      pointer-events: auto;

      mat-icon {
        width: 16px;
        height: 16px;
      }
      &[data-tone='success'] {
        background: var(--color-success-soft);
        color: var(--color-success);
      }
      &[data-tone='danger'] {
        background: var(--color-danger-soft);
        color: var(--color-danger);
      }
    }
    .signal__count {
      font-size: var(--text-xs);
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      line-height: 1;
    }

    // A bar per chosen assessment, its short name in front. The bars end under the icons,
    // clear of the chevron.
    .bars {
      display: grid;
      padding-inline-end: calc(20px + var(--space-2));
    }
    .bars__row {
      display: grid;
      grid-template-columns: 1.75rem minmax(0, 1fr);
      align-items: center;
      gap: var(--space-2);
    }
    .bars__name {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
      font-variant-numeric: tabular-nums;
      font-weight: 700;
      transition: color 0.15s;

      &.is-active {
        color: var(--color-text-strong);
      }
    }
    // The button is taller than the bar it draws, so it is easier to tap.
    .bar {
      display: flex;
      align-items: center;
      width: 100%;
      height: 24px;
      padding: 0;
      border: 0;
      border-radius: 4px;
      background: none;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    // The children at each level, left to right; grey: not assessed.
    .bar__track {
      display: flex;
      width: 100%;
      height: 16px;
      overflow: hidden;
      border-radius: 4px;
      background: var(--chart-none);
      transition: box-shadow 0.15s;
      animation: bar-in 0.5s cubic-bezier(0.2, 0.7, 0.2, 1) both;
    }
    // The bar the card describes.
    .bar.is-active .bar__track {
      box-shadow: 0 0 0 2px var(--color-text-strong);
    }
    .skill .bar {
      height: 20px;
    }
    .skill .bar__track {
      height: 12px;
    }
    .bar__part {
      display: grid;
      flex: 0 1 auto;
      place-items: center;
      min-width: 6px;
      height: 100%;
      overflow: hidden;
      transition: opacity 0.2s;

      // A white line between neighbouring levels: their tints are close.
      & + & {
        box-shadow: inset 2px 0 0 var(--color-surface);
      }
      // A level pointed at stands out in every bar of the row: the others fade.
      &.is-faded {
        opacity: 0.25;
      }
    }
    // Its count, inside each of its parts.
    .bar__value {
      color: var(--level-text);
      font-size: 0.7rem;
      font-variant-numeric: tabular-nums;
      font-weight: 800;
      line-height: 1;
      animation: value-in 0.2s ease-out both;
    }
    .skill .bar__value {
      font-size: 0.625rem;
    }

    // The card: this assessment's children per level, against the one before.
    .bar-card {
      width: max-content;
      min-width: 220px;
      max-width: min(300px, calc(100vw - 32px));
      padding: var(--space-2) var(--space-2) 6px;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      box-shadow: var(--shadow-3);
      color: var(--color-text);
      font-size: var(--text-xs);
      animation: card-in 0.14s ease-out both;
    }
    .bar-card p {
      margin: 0;
    }
    .bar-card .bar-card__head {
      display: flex;
      flex-direction: column;
      margin-bottom: 4px;
      padding: 0 6px 6px;
      border-bottom: 1px solid var(--color-border);
    }
    .bar-card__name {
      color: var(--color-text-strong);
      font-size: var(--text-sm);
      font-weight: 800;
      line-height: 1.3;
    }
    .bar-card__sub {
      color: var(--color-text-muted);
      font-weight: 600;
    }
    // Mark, level, then the count (or the count before, an arrow, and the count now): the same
    // columns in every line, so the numbers line up.
    .bar-card__cols,
    .bar-card__row {
      display: grid;
      grid-template-columns: 18px minmax(0, 1fr) 3ch;
      align-items: center;
      column-gap: var(--space-2);
      padding: 2px 6px;
    }
    .bar-card.is-compare .bar-card__cols,
    .bar-card.is-compare .bar-card__row {
      grid-template-columns: 18px minmax(0, 1fr) 3ch 1.25ch 3ch;
    }
    .bar-card__cols {
      color: var(--color-text-muted);
      font-size: 0.65rem;
      font-weight: 700;

      .bar-card__from {
        grid-column: 3;
      }
      .bar-card__to {
        grid-column: 5;
        color: inherit;
        font-weight: inherit;
      }
    }
    .bar-card__row {
      min-height: 26px;
      border-radius: 6px;
      transition:
        background-color 0.15s,
        opacity 0.15s;

      // Other results and "not assessed" come after the levels, under a line.
      &.is-level + &:not(.is-level) {
        margin-top: 4px;
        border-top: 1px dashed var(--color-border);
        border-radius: 0 0 6px 6px;
      }
      // The level pointed at, in its colour; the others step back.
      &.is-focus {
        background: color-mix(in srgb, var(--row-tint) 40%, transparent);
        color: var(--color-text-strong);
        font-weight: 700;
      }
    }
    .bar-card.has-focus .bar-card__row:not(.is-focus) {
      opacity: 0.55;
    }
    .bar-card .mark {
      width: 18px;
      height: 18px;
      font-size: 0.65rem;
    }
    .bar-card .mark--none {
      justify-self: center;
      width: 14px;
      height: 14px;
    }
    .bar-card__label {
      min-width: 0;
      line-height: 1.25;
    }
    .bar-card__from,
    .bar-card__to {
      font-variant-numeric: tabular-nums;
      text-align: end;
    }
    .bar-card__from,
    .bar-card__arrow {
      color: var(--color-text-muted);
    }
    .bar-card__arrow {
      text-align: center;
    }
    .bar-card__to {
      color: var(--color-text-strong);
      font-weight: 800;
    }

    @keyframes bar-in {
      from {
        clip-path: inset(0 100% 0 0);
      }
      to {
        clip-path: inset(0);
      }
    }
    @keyframes value-in {
      from {
        opacity: 0;
        transform: translateY(2px);
      }
    }
    @keyframes card-in {
      from {
        opacity: 0;
        transform: translateY(4px) scale(0.98);
      }
    }
    // Without motion: no drawing in (its delays would only hold the bars back).
    @media (prefers-reduced-motion: reduce) {
      .bar__track,
      .bar__value,
      .bar-card {
        animation: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverviewTab {
  protected readonly catalog = inject(CatalogText);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);

  readonly view = input.required<CenterView>();

  protected readonly opened = signal<ReadonlySet<number>>(new Set());
  protected readonly levels = LEVELS;
  /** The parts of a bar, left to right: the levels, other results, those not assessed. */
  protected readonly parts = STANDINGS;
  protected readonly changeKinds: readonly Change[] = ['up', 'same', 'down'];
  protected readonly color = STANDING_COLOR;
  protected readonly tint = STANDING_TINT;
  protected readonly mark = STANDING_MARK;
  protected readonly changeIcon = CHANGE_ICON;
  protected readonly share = percent;
  /** The children with a level: neither another result nor not assessed. */
  protected readonly assessed = totalOf;
  protected readonly labelKey = standingLabelKey;
  protected readonly isLevel = isLevel;
  protected readonly valueMinShare = VALUE_MIN_SHARE;

  /** The bar whose card is open (one at a time). */
  protected readonly active = signal<ActiveBar | null>(null);
  protected readonly cardPositions = CARD_POSITIONS;
  /** The card is placed where the bars were, so it closes when the page scrolls. */
  protected readonly cardScroll = createCloseScrollStrategy(inject(Injector), { threshold: 8 });
  protected readonly noOrigin = { x: 0, y: 0 };
  private closeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // Other assessments chosen: the open card describes bars that are gone.
    effect(() => {
      this.view();
      untracked(() => this.close());
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.closeTimer));
  }

  protected readonly levelsLegend: readonly LegendItem[] = [...levelLegend(true), ...CHANGE_LEGEND];
  /** "Other result" only when some result isn't a level: it is rare. */
  protected readonly domainsLegend = computed<readonly LegendItem[]>(() => [
    ...levelLegend(),
    ...(this.view().domains.some((domain) =>
      domain.skills.some((row) => row.bars.some((bar) => bar.counts.other > 0)),
    )
      ? [{ label: standingLabelKey('other'), bar: STANDING_COLOR.other }]
      : []),
    { label: 'dashboard.notAssessed', bar: 'var(--chart-none)' },
    { label: 'dashboard.children.filter.better', icon: 'arrow-up', tone: 'success' },
    { label: 'dashboard.children.filter.help', icon: 'help', tone: 'danger' },
  ]);

  protected colorOf(domain: DomainRow): string {
    return domainColors(domain.domain.slug).color;
  }

  protected nameOf(row: SkillBars): string {
    return this.catalog.competencyName(row.competency);
  }

  /**
   * What a screen reader says for a bar: the assessment, then the children at each level (all
   * four), other results and those not assessed.
   */
  protected labelOf(bar: LevelRow): string {
    this.language.current();
    const counts = STANDINGS.filter((part) => bar.counts[part] > 0 || isLevel(part)).map(
      (part) => `${this.transloco.translate(standingLabelKey(part))} ${bar.counts[part]}`,
    );
    const session = this.transloco.translate('assessment.sessionN', { n: bar.session });
    return `${session}: ${counts.join(', ')}`;
  }

  /** The card's lines: the four levels, then other results and those not assessed, if any. */
  protected cardParts(active: ActiveBar): Standing[] {
    const rest = (['other', 'none'] as const).filter(
      (part) => active.bar.counts[part] > 0 || (active.before?.counts[part] ?? 0) > 0,
    );
    return [...LEVELS, ...rest];
  }

  /** The level pointed at in a row's bars, if its card is open. */
  protected focusIn(row: SkillBars): Standing | null {
    const active = this.active();
    return active?.row === row ? active.level : null;
  }

  protected isActive(row: SkillBars, bar: LevelRow): boolean {
    const active = this.active();
    return active?.row === row && active.bar === bar;
  }

  /** A mouse opens the card by pointing. Touch and pen open it with a tap (see tap). */
  protected hover(row: SkillBars, bar: LevelRow, event: PointerEvent): void {
    if (event.pointerType === 'mouse') this.show(row, bar, event);
  }

  /** The card waits a moment after the pointer leaves: it may be on its way to the next bar. */
  protected leave(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => this.close(), CLOSE_DELAY_MS);
  }

  protected tap(row: SkillBars, bar: LevelRow, event: Event): void {
    this.show(row, bar, event);
  }

  /** Keyboard focus opens the card too; a click's focus keeps the level it points at. */
  protected focused(row: SkillBars, bar: LevelRow, event: Event): void {
    if (!this.isActive(row, bar)) this.show(row, bar, event);
  }

  protected blurred(row: SkillBars, bar: LevelRow): void {
    if (this.isActive(row, bar)) this.close();
  }

  /** A click or tap elsewhere closes the card; one on another bar opens that bar's instead. */
  protected clickedOutside(event: MouseEvent): void {
    if (event.target instanceof Element && event.target.closest('.bar')) return;
    this.close();
  }

  protected close(): void {
    clearTimeout(this.closeTimer);
    this.active.set(null);
  }

  protected toggle(id: number): void {
    // A skill's bars may be about to go: their card goes with them.
    this.close();
    this.opened.update((set) => {
      const next = new Set(set);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  /** Opens the card for a bar, pointing at the part under the pointer (if any). */
  private show(row: SkillBars, bar: LevelRow, event: Event): void {
    clearTimeout(this.closeTimer);
    const button = event.currentTarget as HTMLElement;
    const part =
      event.target instanceof Element ? event.target.closest<HTMLElement>('[data-part]') : null;
    const bars = (button.closest('.bars') ?? button).getBoundingClientRect();
    const at = (part ?? button).getBoundingClientRect();
    const index = row.bars.indexOf(bar);
    this.active.set({
      row,
      bar,
      before: index > 0 ? row.bars[index - 1] : null,
      level: (part?.dataset['part'] as Standing | undefined) ?? null,
      origin: { x: at.left + at.width / 2, y: bars.top, width: 0, height: bars.height },
    });
  }
}
