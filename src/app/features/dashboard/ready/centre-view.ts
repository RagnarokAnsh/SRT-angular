import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { forkJoin, map } from 'rxjs';

import { toIsoDate } from '@core/util/dates';
import { createLoader } from '@shared/loader';
import { scrollToElement } from '@shared/scroll';
import { ErrorState } from '@shared/ui/error-state';
import { LevelBadge } from '@shared/ui/level-badge';
import { PageHeader } from '@shared/ui/page-header';
import { Skeleton } from '@shared/ui/skeleton';
import { StateMessage } from '@shared/ui/state-message';

import { ReadyChildView } from './child-view';
import { ReadyDomains, ReadyOverview, ReadyTiles, type TileId } from './overview';
import { ReadyStore } from './ready-store';
import { Legend, LEVELS_LEGEND } from './legend';
import { ReadyText } from './ready-text';
import { centreSheets } from './report';
import { type ChildSummary, type Standing, centreSummary, childrenMostHelp } from './rules';

type ChildFilter =
  | { kind: 'tile'; id: TileId }
  | { kind: 'level'; standing: Standing }
  | { kind: 'competency'; id: number };

/**
 * One Anganwadi centre (READY layout 2): four numbers, how children are doing, where they
 * need help, their progress, the list of children, and who needs the most help. `?child=`
 * opens a child's page. Workers see their own centre; officials open it from their area.
 */
@Component({
  selector: 'app-ready-centre',
  imports: [
    Legend,
    MatButtonModule,
    MatIconModule,
    RouterLink,
    TranslocoPipe,
    ErrorState,
    LevelBadge,
    PageHeader,
    Skeleton,
    StateMessage,
    ReadyChildView,
    ReadyDomains,
    ReadyOverview,
    ReadyTiles,
  ],
  template: `
    @if (loader.error(); as error) {
      <app-page-header>
        <span pageTitle>{{ fallbackName() || ('dashboard.title' | transloco) }}</span>
      </app-page-header>
      <app-error-state [error]="error" (retry)="loader.reload()" />
    } @else if (!data()) {
      <app-page-header>
        <span pageTitle>{{ fallbackName() || ('dashboard.title' | transloco) }}</span>
      </app-page-header>
      <app-skeleton variant="tiles" [count]="4" />
      <app-skeleton variant="rows" [count]="4" />
    } @else if (openChild(); as c) {
      <app-ready-child
        [summary]="c"
        [allDomains]="data()!.domains"
        [place]="place()"
        [canRecord]="mode() === 'worker'"
        (back)="showChild(null)"
      />
    } @else {
      @let centre = data()!.centre;
      <app-page-header>
        <span pageTitle>{{ centre.name || fallbackName() }}</span>
        <span pageSubtitle>{{ subtitle() }}</span>
        <ng-container ngProjectAs="[pageActions]">
          <ng-content select="[headerActions]" />
        </ng-container>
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
      </app-page-header>

      @if (!centre.children.length) {
        <app-state-message
          icon="children"
          [title]="'assessment.noChildren' | transloco"
          [message]="'assessment.noChildrenMessage' | transloco"
        />
      } @else {
        <app-ready-tiles
          [tally]="centre.tally"
          [selected]="filter()?.kind === 'tile' ? tileSelected() : null"
          (picked)="pick({ kind: 'tile', id: $event })"
        />
        <app-legend class="legend" [items]="legend" />

        <app-ready-overview
          [tally]="centre.tally"
          [domains]="data()!.domains"
          hint="ready.hint.children"
          [level]="levelSelected()"
          [competency]="competencySelected()"
          (levelPicked)="pick({ kind: 'level', standing: $event })"
          (competencyPicked)="pick({ kind: 'competency', id: $event })"
        />

        <section class="card card--wide" id="ready-list">
          <div class="card-head">
            <h2>{{ 'ready.centre.listTitle' | transloco }}</h2>
            @if (filterLabel(); as label) {
              <button class="chip" type="button" (click)="filter.set(null)">
                {{ label }}
                <mat-icon svgIcon="close" aria-hidden="true" />
              </button>
            }
          </div>
          @if (rows().length) {
            <div class="table-wrap">
              <table class="stack">
                <thead>
                  <tr>
                    <th>{{ 'ready.report.symbol' | transloco }}</th>
                    <th>{{ 'ready.report.childName' | transloco }}</th>
                    <th>{{ 'ready.report.level' | transloco }}</th>
                    <th class="num">{{ 'ready.centre.assessed' | transloco }}</th>
                    <th class="num">{{ 'ready.centre.needHelp' | transloco }}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of rows(); track row.child.id) {
                    <tr>
                      <td>
                        @if (row.child.symbol) {
                          <span class="symbol">{{ row.child.symbol }}</span>
                        }
                      </td>
                      <td class="stack-head">
                        <button type="button" class="link" (click)="showChild(row.child.id)">
                          {{ row.child.name }}
                        </button>
                      </td>
                      <td [attr.data-label]="'ready.report.level' | transloco">
                        @if (row.now === 'notStarted') {
                          <span class="muted">{{ 'ready.notStarted' | transloco }}</span>
                        } @else {
                          <app-level-badge [level]="row.now" />
                        }
                      </td>
                      <td class="num" [attr.data-label]="'ready.centre.assessed' | transloco">
                        {{ 'ready.ofTotal' | transloco: { n: row.assessed, total: row.total } }}
                      </td>
                      <td class="num" [attr.data-label]="'ready.centre.needHelp' | transloco">
                        @if (row.help.length) {
                          <span class="help-count">{{
                            'ready.competencyCount' | transloco: { n: row.help.length }
                          }}</span>
                        } @else {
                          <span class="muted">–</span>
                        }
                      </td>
                      <td class="num">
                        <button mat-button type="button" (click)="showChild(row.child.id)">
                          {{ 'ready.view' | transloco }}
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="empty">{{ 'ready.centre.noMatch' | transloco }}</p>
          }
        </section>

        <div class="grid grid--highlights">
          <section class="card">
            <h2>{{ 'ready.mostHelp.title' | transloco }}</h2>
            @if (mostHelp().length) {
              <div class="table-wrap">
                <table class="stack">
                  <thead>
                    <tr>
                      <th></th>
                      <th>{{ 'ready.report.symbol' | transloco }}</th>
                      <th>{{ 'ready.report.childName' | transloco }}</th>
                      <th>{{ 'ready.mostHelp.competencies' | transloco }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of mostHelp(); track row.child.id; let i = $index) {
                      <tr>
                        <td class="rank">{{ i + 1 }}</td>
                        <td>
                          @if (row.child.symbol) {
                            <span class="symbol">{{ row.child.symbol }}</span>
                          }
                        </td>
                        <td class="stack-head">
                          <button type="button" class="link" (click)="showChild(row.child.id)">
                            {{ row.child.name }}
                          </button>
                        </td>
                        <td
                          class="stack-block"
                          [attr.data-label]="'ready.mostHelp.competencies' | transloco"
                        >
                          {{ helpNames(row) }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <p class="empty">{{ 'ready.mostHelp.empty' | transloco }}</p>
            }
          </section>
          <app-ready-domains [tally]="centre.tally" [domains]="data()!.domains" />
        </div>

        <section class="card card--wide">
          <h2>{{ 'ready.how.listsTitle' | transloco }}</h2>
          <ul class="how">
            <li>{{ 'ready.how.help' | transloco }}</li>
            <li>{{ 'ready.how.ready' | transloco }}</li>
            <li>{{ 'ready.how.level' | transloco }}</li>
            <li>{{ 'ready.how.children' | transloco }}</li>
            <li>{{ 'ready.how.domains' | transloco }}</li>
          </ul>
        </section>

        @if (mode() === 'worker' && !centre.tally.started) {
          <app-state-message
            icon="assessment"
            [title]="'dashboard.noResults.title' | transloco"
            [message]="'dashboard.noResults.message' | transloco"
          >
            <a mat-flat-button routerLink="/competencies">
              <mat-icon svgIcon="assessment" aria-hidden="true" />
              {{ 'dashboard.noResults.start' | transloco }}
            </a>
          </app-state-message>
        }
      }
    }
  `,
  styleUrl: './ready.scss',
  styles: `
    .grid--highlights {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 460px), 1fr));
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadyCentreView {
  protected readonly legend = LEVELS_LEGEND;
  private readonly store = inject(ReadyStore);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly txt = inject(ReadyText);

  readonly centreId = input.required<number>();
  /** `worker`: the centre's own worker (or an administrator); `official`: opened from an area. */
  readonly mode = input<'worker' | 'official'>('worker');
  /** Query parameter: the child whose page is open. */
  readonly child = input<string | undefined>();
  readonly fallbackName = input<string | null>(null);
  readonly loaded = output<string>();

  protected readonly exporting = signal(false);
  protected readonly filter = signal<ChildFilter | null>(null);

  protected readonly loader = createLoader(
    () =>
      forkJoin({ raw: this.store.centre(this.centreId()), domains: this.store.domains() }).pipe(
        map(({ raw, domains }) => ({ centre: centreSummary(raw, domains), domains })),
      ),
    { lazy: true },
  );
  protected readonly data = computed(() => this.loader.data() ?? null);

  protected readonly place = computed(() => {
    const c = this.data()?.centre;
    return {
      centre: c?.name ?? '',
      sector: c?.sector ?? '',
      project: c?.project ?? '',
      district: c?.district ?? '',
      state: c?.state ?? '',
    };
  });

  protected readonly openChild = computed<ChildSummary | null>(() => {
    const id = Number(this.child());
    return this.data()?.centre.children.find((c) => c.child.id === id) ?? null;
  });

  protected readonly subtitle = computed(() => {
    this.txt.lang();
    const c = this.data()?.centre;
    if (!c) return '';
    return [
      c.worker ? this.txt.t('ready.centre.worker', { name: c.worker }) : '',
      c.tally.lastDate
        ? this.txt.t('ready.updated', { date: this.txt.date(c.tally.lastDate) })
        : '',
    ]
      .filter(Boolean)
      .join(' · ');
  });

  protected readonly tileSelected = computed(() => {
    const f = this.filter();
    return f?.kind === 'tile' ? f.id : null;
  });
  protected readonly levelSelected = computed(() => {
    const f = this.filter();
    return f?.kind === 'level' ? f.standing : null;
  });
  protected readonly competencySelected = computed(() => {
    const f = this.filter();
    return f?.kind === 'competency' ? f.id : null;
  });

  protected readonly rows = computed(() => {
    const children = this.data()?.centre.children ?? [];
    const f = this.filter();
    if (!f) return children;
    switch (f.kind) {
      case 'tile':
        return children.filter((c) =>
          f.id === 'started'
            ? c.started
            : f.id === 'schoolReady'
              ? c.schoolReady
              : f.id === 'needHelp'
                ? c.help.length > 0
                : true,
        );
      case 'level':
        return children.filter((c) => c.now === f.standing);
      case 'competency':
        return children.filter((c) => c.help.some((r) => r.competency.id === f.id));
    }
  });

  protected readonly filterLabel = computed(() => {
    this.txt.lang();
    const f = this.filter();
    if (!f) return null;
    switch (f.kind) {
      case 'tile':
        return this.txt.t(`ready.tiles.${f.id}`);
      case 'level':
        return this.txt.level(f.standing);
      case 'competency': {
        const c = this.data()
          ?.domains.flatMap((d) => d.competencies)
          .find((x) => x.id === f.id);
        return c ? this.txt.t('ready.filter.needHelpIn', { name: this.txt.competency(c) }) : null;
      }
    }
  });

  protected readonly mostHelp = computed(() =>
    childrenMostHelp(this.data()?.centre.children ?? []),
  );

  constructor() {
    effect(() => {
      this.centreId();
      untracked(() => {
        this.loader.clear();
        this.loader.reload();
        this.filter.set(null);
      });
    });
    effect(() => {
      const name = this.data()?.centre.name;
      if (name) untracked(() => this.loaded.emit(name));
    });
  }

  protected helpNames(row: ChildSummary): string {
    this.txt.lang();
    return row.help.map((r) => this.txt.competency(r.competency)).join(', ');
  }

  protected pick(next: ChildFilter): void {
    const same = JSON.stringify(this.filter()) === JSON.stringify(next);
    this.filter.set(same || (next.kind === 'tile' && next.id === 'total') ? null : next);
    setTimeout(() => {
      const list = this.host.nativeElement.querySelector('#ready-list');
      if (list) scrollToElement(list);
    });
  }

  protected showChild(id: number | null): void {
    void this.router.navigate([], { queryParams: { child: id }, queryParamsHandling: 'merge' });
  }

  protected async download(): Promise<void> {
    const data = this.data();
    if (!data || this.exporting()) return;
    this.exporting.set(true);
    try {
      const sheets = centreSheets(data.centre, data.domains, this.txt, toIsoDate());
      await this.txt.download(sheets, data.centre.name || 'centre');
    } finally {
      this.exporting.set(false);
    }
  }
}
