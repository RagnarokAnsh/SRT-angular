import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { SESSION_NUMBERS } from '@core/models/assessment';
import type { Domain } from '@core/models/competency';
import { domainColors } from '@core/catalog/framework';
import { toIsoDate } from '@core/util/dates';
import { scrollToElement } from '@shared/scroll';
import { LevelBadge } from '@shared/ui/level-badge';
import { PageHeader } from '@shared/ui/page-header';

import { CHILD_LEGEND, Legend } from './legend';
import { STANDING_FILL } from './level-bar';
import { type ChildPlace, childSheets } from './report';
import { ReadyText } from './ready-text';
import type { ChildSummary, CompetencyResult } from './rules';

type ChildPanel = 'assessed' | 'improved' | { domain: number };

/**
 * One child (READY layout 1): who they are, three numbers, a box per domain with each
 * competency coloured by its latest level (first → now), and what to work on.
 */
@Component({
  selector: 'app-ready-child',
  imports: [
    Legend,
    MatButtonModule,
    MatIconModule,
    RouterLink,
    TranslocoPipe,
    LevelBadge,
    PageHeader,
  ],
  template: `
    <app-page-header>
      <span pageTitle class="title">
        @if (summary().child.symbol) {
          <span class="symbol">{{ summary().child.symbol }}</span>
        }
        {{ summary().child.name }}
      </span>
      <span pageSubtitle>{{ subtitle() }}</span>
      <button pageActions mat-button type="button" (click)="back.emit()">
        <mat-icon svgIcon="arrow-left" aria-hidden="true" />
        {{ 'ready.child.back' | transloco }}
      </button>
      <button
        pageActions
        mat-stroked-button
        type="button"
        [disabled]="exporting()"
        (click)="download()"
      >
        <mat-icon svgIcon="excel" aria-hidden="true" />
        {{ 'ready.report.button' | transloco }}
      </button>
      @if (canRecord()) {
        <a pageActions mat-flat-button routerLink="/competencies">
          <mat-icon svgIcon="assessment" aria-hidden="true" />
          {{ 'ready.child.record' | transloco }}
        </a>
      }
    </app-page-header>

    <div class="tiles">
      <button
        type="button"
        class="tile tile--started"
        [class.is-selected]="panel() === 'assessed'"
        (click)="toggle('assessed')"
      >
        <span class="value">{{ summary().assessed }}/{{ summary().total }}</span>
        <span class="label">{{ 'ready.child.tiles.assessed' | transloco }}</span>
      </button>
      <button
        type="button"
        class="tile tile--ready"
        [class.is-selected]="panel() === 'improved'"
        (click)="toggle('improved')"
      >
        <span class="value">{{ summary().improved.length }}</span>
        <span class="label">{{ 'ready.child.tiles.improved' | transloco }}</span>
      </button>
      <button type="button" class="tile tile--help" (click)="toHelp()">
        <span class="value">{{ summary().help.length }}</span>
        <span class="label">{{ 'ready.child.tiles.help' | transloco }}</span>
      </button>
    </div>

    @switch (panelKind()) {
      @case ('assessed') {
        <section class="card card--wide">
          <div class="card-head">
            <h2>{{ 'ready.child.assessedTitle' | transloco }}</h2>
            <button class="chip" type="button" (click)="panel.set(null)">
              {{ 'ready.close' | transloco }}
            </button>
          </div>
          <div class="table-wrap">
            <table class="stack">
              <thead>
                <tr>
                  <th>{{ 'ready.report.competency' | transloco }}</th>
                  <th>{{ 'ready.report.domain' | transloco }}</th>
                  <th>{{ 'ready.report.latestLevel' | transloco }}</th>
                  <th>{{ 'ready.report.lastAssessment' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (r of summary().results; track r.competency.id) {
                  <tr>
                    <td class="stack-head">{{ txt.competency(r.competency) }}</td>
                    <td class="muted" [attr.data-label]="'ready.report.domain' | transloco">
                      {{ txt.domain(r.domain) }}
                    </td>
                    <td [attr.data-label]="'ready.report.latestLevel' | transloco">
                      @if (r.latest) {
                        <app-level-badge [level]="r.latest" />
                      } @else {
                        <span class="muted">{{ 'ready.notAssessed' | transloco }}</span>
                      }
                    </td>
                    <td class="muted" [attr.data-label]="'ready.report.lastAssessment' | transloco">
                      {{ txt.date(r.lastDate) }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
      @case ('improved') {
        <section class="card card--wide">
          <div class="card-head">
            <h2>{{ 'ready.child.improvedTitle' | transloco }}</h2>
            <button class="chip" type="button" (click)="panel.set(null)">
              {{ 'ready.close' | transloco }}
            </button>
          </div>
          @if (summary().improved.length) {
            <div class="table-wrap">
              <table class="stack">
                <thead>
                  <tr>
                    <th>{{ 'ready.report.competency' | transloco }}</th>
                    <th>{{ 'ready.report.firstLevel' | transloco }}</th>
                    <th>{{ 'ready.report.latestLevel' | transloco }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of summary().improved; track r.competency.id) {
                    <tr>
                      <td class="stack-head">{{ txt.competency(r.competency) }}</td>
                      <td [attr.data-label]="'ready.report.firstLevel' | transloco">
                        <app-level-badge [level]="r.first" />
                      </td>
                      <td [attr.data-label]="'ready.report.latestLevel' | transloco">
                        <app-level-badge [level]="r.latest" />
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="empty">{{ 'ready.child.noImproved' | transloco }}</p>
          }
        </section>
      }
      @case ('domain') {
        @if (openDomain(); as d) {
          <section class="card card--wide">
            <div class="card-head">
              <h2>{{ txt.domain(d.domain) }}</h2>
              <button class="chip" type="button" (click)="panel.set(null)">
                {{ 'ready.close' | transloco }}
              </button>
            </div>
            <div class="table-wrap">
              <table class="stack">
                <thead>
                  <tr>
                    <th>{{ 'ready.report.competency' | transloco }}</th>
                    @for (n of sessions; track n) {
                      <th>{{ 'ready.sessionN' | transloco: { n } }}</th>
                    }
                    <th>{{ 'ready.report.comparison' | transloco }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of d.results; track r.competency.id) {
                    <tr>
                      <td class="stack-head">{{ txt.competency(r.competency) }}</td>
                      @for (n of sessions; track n) {
                        <td [attr.data-label]="'ready.sessionN' | transloco: { n }">
                          @if (mark(r, n); as m) {
                            <app-level-badge [level]="m.level" />
                            <div class="muted small">{{ txt.date(m.date) }}</div>
                          } @else {
                            <span class="muted">–</span>
                          }
                        </td>
                      }
                      <td [attr.data-label]="'ready.report.comparison' | transloco">
                        @if (r.change) {
                          <span [attr.data-change]="r.change" class="change">{{
                            'ready.change.' + r.change | transloco
                          }}</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
      }
    }

    <h2 class="section-title">{{ 'ready.child.domainsTitle' | transloco }}</h2>
    <app-legend class="legend" [items]="legend" />
    <div class="child-body">
      <div class="domains">
        @for (d of domains(); track d.domain.id) {
          <button
            type="button"
            class="domain"
            [class.is-selected]="isOpen(d.domain.id)"
            [style.--domain]="d.color"
            (click)="toggle({ domain: d.domain.id })"
          >
            <span class="domain-head">
              <span>{{ txt.domain(d.domain) }}</span>
              <span class="domain-count">{{ d.assessed }}/{{ d.results.length }}</span>
            </span>
            <span class="blocks">
              @for (r of d.results; track r.competency.id) {
                <span
                  class="block"
                  [class.is-none]="!r.latest"
                  [style.background]="r.latest ? fill[r.latest] : null"
                >
                  <span class="block-top">
                    <span class="block-name">{{ txt.competency(r.competency) }}</span>
                    @if (r.help) {
                      <mat-icon svgIcon="warning" class="block-help" aria-hidden="true" />
                    }
                  </span>
                  <span class="block-level">{{ txt.journey(r) }}</span>
                </span>
              }
            </span>
          </button>
        }
      </div>

      <section class="card help-card" id="ready-help">
        <h2>{{ 'ready.child.helpTitle' | transloco }}</h2>
        @if (summary().help.length) {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{{ 'ready.report.competency' | transloco }}</th>
                  <th>{{ 'ready.report.reason' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (r of summary().help; track r.competency.id) {
                  <tr>
                    <td>
                      {{ txt.competency(r.competency) }}
                      <span class="sub">{{ txt.domain(r.domain) }}</span>
                    </td>
                    <td>
                      <span class="help-count">{{ txt.reason(r) }}</span>
                      <span class="sub">{{ txt.date(r.lastDate) }}</span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="empty">{{ 'ready.child.noHelp' | transloco }}</p>
        }
      </section>
    </div>
  `,
  styleUrl: './ready.scss',
  styles: `
    .title {
      display: inline-flex;
      align-items: center;
      gap: var(--space-3);

      .symbol {
        min-width: 40px;
        height: 40px;
        font-size: var(--text-xl);
      }
    }
    .small {
      font-size: var(--text-xs);
    }
    .change {
      font-weight: 700;
      &[data-change='up'] {
        color: var(--color-success);
      }
      &[data-change='down'] {
        color: var(--color-danger);
      }
    }
    /* As in the client's layout: the domain boxes, and the areas of intervention beside them. */
    .child-body {
      display: grid;
      gap: var(--space-3);
      align-items: start;
      margin-bottom: var(--space-4);

      @media (min-width: 1100px) {
        grid-template-columns: minmax(0, 3fr) minmax(300px, 1.15fr);
      }
    }
    .domains {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
      gap: var(--space-3);
    }
    .help-card {
      margin: 0;

      @media (min-width: 1100px) {
        position: sticky;
        top: var(--space-4);
      }
    }
    .sub {
      display: block;
      color: var(--color-text-muted);
      font-size: var(--text-xs);
      font-weight: 400;
    }
    .domain {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: 0 0 var(--space-3);
      overflow: hidden;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-lg);
      background: var(--color-surface);
      box-shadow: var(--shadow-1);
      color: var(--color-text);
      font: inherit;
      text-align: left;
      cursor: pointer;

      &:hover {
        border-color: var(--color-border-strong);
      }
      &:focus-visible {
        outline: 3px solid var(--color-focus);
        outline-offset: 2px;
      }
      &.is-selected {
        box-shadow: 0 0 0 3px var(--domain);
      }
    }
    .domain-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      padding: var(--space-2) var(--space-3);
      background: var(--domain);
      color: #fff;
      font-weight: 700;
    }
    .domain-count {
      font-size: var(--text-sm);
      font-variant-numeric: tabular-nums;
    }
    .blocks {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
      gap: var(--space-2);
      padding: 0 var(--space-3);
    }
    .block {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-height: 64px;
      padding: var(--space-2);
      border-radius: var(--radius-sm);
      color: var(--level-text);
    }
    .block.is-none {
      border: 1px dashed var(--color-border-strong);
      background: var(--color-surface-muted);
      color: var(--color-text-muted);
    }
    .block-name {
      font-size: var(--text-sm);
      font-weight: 700;
      line-height: 1.2;
    }
    .block-level {
      font-size: var(--text-xs);
      font-weight: 600;
    }
    /* The name and, when help is needed, the warning mark beside it (never over the text). */
    .block-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-1);
    }
    .block-name {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .block-help {
      flex: none;
      width: 16px;
      height: 16px;
      margin-top: 1px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadyChildView {
  protected readonly txt = inject(ReadyText);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly summary = input.required<ChildSummary>();
  readonly allDomains = input.required<readonly Domain[]>();
  readonly place = input.required<ChildPlace>();
  /** Anganwadi workers (and administrators) can record an assessment from here. */
  readonly canRecord = input(false);
  readonly back = output<void>();

  protected readonly panel = signal<ChildPanel | null>(null);
  protected readonly exporting = signal(false);
  protected readonly sessions = SESSION_NUMBERS;
  protected readonly fill = STANDING_FILL;
  protected readonly legend = CHILD_LEGEND;

  protected readonly subtitle = computed(() => {
    this.txt.lang();
    const c = this.summary().child;
    const today = toIsoDate();
    return [
      this.txt.age(c.dateOfBirth, today),
      this.txt.gender(c.gender),
      this.place().centre,
      this.summary().lastDate
        ? this.txt.t('ready.updated', { date: this.txt.date(this.summary().lastDate) })
        : '',
    ]
      .filter(Boolean)
      .join(' · ');
  });

  protected readonly domains = computed(() =>
    this.allDomains().map((domain) => {
      const results = this.summary().results.filter((r) => r.domain.id === domain.id);
      return {
        domain,
        color: domainColors(domain.slug).color,
        results,
        assessed: results.filter((r) => r.latest).length,
      };
    }),
  );

  protected readonly panelKind = computed(() => {
    const p = this.panel();
    return p === null ? null : typeof p === 'string' ? p : 'domain';
  });

  protected readonly openDomain = computed(() => {
    const p = this.panel();
    return p && typeof p === 'object' ? this.domains().find((d) => d.domain.id === p.domain) : null;
  });

  protected isOpen(id: number): boolean {
    const p = this.panel();
    return !!p && typeof p === 'object' && p.domain === id;
  }

  protected toggle(next: ChildPanel): void {
    const same = JSON.stringify(this.panel()) === JSON.stringify(next);
    this.panel.set(same ? null : next);
    if (!same && typeof next === 'object') {
      // The table opens above the boxes: bring it into view.
      setTimeout(() => {
        const card = this.host.nativeElement.querySelector('.card--wide');
        if (card) scrollToElement(card);
      });
    }
  }

  protected toHelp(): void {
    const target = this.host.nativeElement.querySelector('#ready-help');
    if (target) scrollToElement(target);
  }

  protected mark(r: CompetencyResult, session: number) {
    return r.marks.find((m) => m.session === session) ?? null;
  }

  protected async download(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      const sheets = childSheets(
        this.summary(),
        this.place(),
        this.allDomains(),
        this.txt,
        toIsoDate(),
      );
      await this.txt.download(sheets, this.summary().child.name || 'child');
    } finally {
      this.exporting.set(false);
    }
  }
}
