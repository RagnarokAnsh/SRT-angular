import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { Domain } from '@core/models/competency';

import { LevelBar } from './level-bar';
import { ReadyText } from './ready-text';
import { type Standing, type Tally, domainsStruggling, percent } from './rules';

export type TileId = 'total' | 'started' | 'schoolReady' | 'needHelp';
export const TILES: readonly TileId[] = ['total', 'started', 'schoolReady', 'needHelp'];

/** The four headline numbers, each a button. */
@Component({
  selector: 'app-ready-tiles',
  imports: [TranslocoPipe],
  template: `
    <div class="tiles">
      @for (tile of tiles(); track tile.id) {
        <button
          type="button"
          class="tile"
          [class]="'tile tile--' + tile.tone"
          [class.is-selected]="selected() === tile.id"
          [attr.aria-pressed]="selected() === tile.id"
          (click)="picked.emit(tile.id)"
        >
          <span class="value">{{ tile.value }}</span>
          <span class="label">{{ 'ready.tiles.' + tile.id | transloco }}</span>
          @if (tile.share !== null) {
            <span class="sub">{{ 'ready.tiles.share' | transloco: { percent: tile.share } }}</span>
          }
        </button>
      }
    </div>
  `,
  styleUrl: './ready.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadyTiles {
  readonly tally = input.required<Tally>();
  readonly selected = input<TileId | null>(null);
  readonly picked = output<TileId>();

  protected readonly tiles = computed(() => {
    const t = this.tally();
    return [
      { id: 'total' as const, value: t.children, share: null, tone: 'total' },
      {
        id: 'started' as const,
        value: t.started,
        share: percent(t.started, t.children),
        tone: 'started',
      },
      {
        id: 'schoolReady' as const,
        value: t.schoolReady,
        share: percent(t.schoolReady, t.children),
        tone: 'ready',
      },
      {
        id: 'needHelp' as const,
        value: t.needHelp,
        share: percent(t.needHelp, t.children),
        tone: 'help',
      },
    ];
  });
}

/**
 * How children are doing, the competencies where they need help, and their progress since
 * first checked. Clicking a level or a competency asks the page to narrow its list.
 */
@Component({
  selector: 'app-ready-overview',
  imports: [TranslocoPipe, LevelBar],
  template: `
    <div class="grid overview">
      <section class="card card--how">
        <h2>{{ 'ready.how.title' | transloco }}</h2>
        <p class="hint">{{ hint() + '.level' | transloco }}</p>
        <app-level-bar
          [counts]="tally().now"
          [clickable]="true"
          [selected]="level()"
          (picked)="levelPicked.emit($event)"
        />
      </section>

      <section class="card card--help">
        <h2>{{ 'ready.helpCompetencies.title' | transloco }}</h2>
        <p class="hint">{{ hint() + '.competency' | transloco }}</p>
        @if (helpList().length) {
          <ul class="plain">
            @for (row of helpList(); track row.competency.id) {
              <li>
                <button
                  type="button"
                  class="row-button"
                  [class.is-selected]="competency() === row.competency.id"
                  [attr.aria-pressed]="competency() === row.competency.id"
                  (click)="competencyPicked.emit(row.competency.id)"
                >
                  <span>
                    {{ txt.competency(row.competency) }}
                    <span class="muted small">· {{ txt.domain(row.domain) }}</span>
                  </span>
                  <span class="count">{{ row.children }}</span>
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="empty">{{ 'ready.helpCompetencies.empty' | transloco }}</p>
        }
      </section>

      <section class="card card--progress">
        <h2>{{ 'ready.progress.title' | transloco }}</h2>
        <h3>{{ 'ready.progress.first' | transloco }}</h3>
        <app-level-bar [counts]="tally().first" />
        <h3>{{ 'ready.progress.now' | transloco }}</h3>
        <app-level-bar
          [counts]="tally().now"
          [clickable]="true"
          [selected]="level()"
          (picked)="levelPicked.emit($event)"
        />
        @if (moved(); as m) {
          <p class="hint moved">{{ 'ready.progress.moved' | transloco: m }}</p>
        }
      </section>
    </div>
  `,
  styleUrl: './ready.scss',
  styles: `
    /* As in the client's layout: how children are doing and their progress on the left, the
       competencies needing help beside both (scrolling when longer), so no card has a gap. */
    .overview {
      grid-template-columns: minmax(0, 1fr);

      @media (min-width: 1000px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        grid-template-areas:
          'how help'
          'progress help';

        .card--how {
          grid-area: how;
        }
        .card--progress {
          grid-area: progress;
        }
        .card--help {
          grid-area: help;
          display: flex;
          flex-direction: column;
          /* Its height comes from the two cards beside it, not from the length of its list. */
          contain: size;

          .plain {
            flex: 1 1 0;
            min-height: 0;
            max-height: none;
          }
        }
      }
    }
    .plain {
      max-height: 360px;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      list-style: none;
    }
    .small {
      font-size: var(--text-xs);
    }
    .moved {
      margin: var(--space-3) 0 0 !important;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadyOverview {
  protected readonly txt = inject(ReadyText);

  readonly tally = input.required<Tally>();
  readonly domains = input.required<readonly Domain[]>();
  /** Says what clicking does: `ready.hint.children` (centre) or `ready.hint.units` (area). */
  readonly hint = input.required<string>();
  readonly level = input<Standing | null>(null);
  readonly competency = input<number | null>(null);
  readonly levelPicked = output<Standing>();
  readonly competencyPicked = output<number>();

  protected readonly helpList = computed(() =>
    this.domains()
      .flatMap((domain) =>
        domain.competencies.map((competency) => ({
          domain,
          competency,
          children: this.tally().helpByCompetency.get(competency.id) ?? 0,
        })),
      )
      .filter((row) => row.children > 0)
      .sort((a, b) => b.children - a.children),
  );

  /** Children above Beginning now against when first checked. */
  protected readonly moved = computed(() => {
    const t = this.tally();
    const above = (c: Tally['now']) => c.progressing + c.advancing + c.schoolReady;
    return t.started ? { first: above(t.first), now: above(t.now) } : null;
  });
}

/** Domains where children struggle most (top five). */
@Component({
  selector: 'app-ready-domains',
  imports: [TranslocoPipe],
  template: `
    <section class="card">
      <h2>{{ 'ready.domains.title' | transloco }}</h2>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="stack">
            <thead>
              <tr>
                <th></th>
                <th>{{ 'ready.report.domain' | transloco }}</th>
                <th class="num">{{ 'ready.tiles.needHelp' | transloco }}</th>
                <th>{{ 'ready.domains.hardest' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.domain.id; let i = $index) {
                <tr>
                  <td class="rank">{{ i + 1 }}</td>
                  <td class="stack-head">{{ txt.domain(row.domain) }}</td>
                  <td class="num help-count" [attr.data-label]="'ready.tiles.needHelp' | transloco">
                    {{ row.children }}
                  </td>
                  <td [attr.data-label]="'ready.domains.hardest' | transloco">
                    {{ row.hardest ? txt.competency(row.hardest) : '' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p class="empty">{{ 'ready.helpCompetencies.empty' | transloco }}</p>
      }
    </section>
  `,
  styleUrl: './ready.scss',
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadyDomains {
  protected readonly txt = inject(ReadyText);
  readonly tally = input.required<Tally>();
  readonly domains = input.required<readonly Domain[]>();
  protected readonly rows = computed(() => domainsStruggling(this.tally(), this.domains()));
}
