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
import { TranslocoPipe } from '@jsverse/transloco';
import { forkJoin } from 'rxjs';

import type { AreaInfo, AreaQuery } from '@core/models/dashboard';
import { toIsoDate } from '@core/util/dates';
import { createLoader } from '@shared/loader';
import { scrollToElement } from '@shared/scroll';
import { ErrorState } from '@shared/ui/error-state';
import { PageHeader } from '@shared/ui/page-header';
import { StateMessage } from '@shared/ui/state-message';

import { type Group, type GroupLevel, groupCentres, leadKey } from './area';
import { ReadyDomains, ReadyOverview, ReadyTiles, type TileId } from './overview';
import { ReadyStore } from './ready-store';
import { Legend, LEVELS_LEGEND } from './legend';
import { ReadyText } from './ready-text';
import { areaSheets } from './report';
import {
  type Standing,
  childrenMostHelp,
  needHelpShare,
  schoolReadyShare,
  tally,
  topByNeedHelp,
  topBySchoolReady,
} from './rules';

/** Where a click leads: a district, project, sector or centre (and a child in it). */
export interface OpenTarget {
  districtId: number | null;
  project: string | null;
  sector: string | null;
  centreId: number | null;
  childId?: number;
  name: string;
}

type UnitFilter = { kind: 'level'; standing: Standing } | { kind: 'competency'; id: number };

/** What each area lists: a state and a district their projects, a project its sectors, … */
const UNITS: Record<AreaQuery['level'], GroupLevel> = {
  state: 'project',
  district: 'project',
  project: 'sector',
  sector: 'center',
};

interface HighlightRow {
  /** Text cells shown before the name (the centre of a child). */
  before?: string[];
  name: string;
  cells: string[];
  target: OpenTarget | null;
}

interface Highlight {
  id: string;
  title: string;
  /** How many columns, from the first, hold text (the rest are numbers). */
  text: number;
  columns: string[];
  rows: HighlightRow[];
}

export function targetOf(g: Group): OpenTarget {
  return {
    districtId: g.key.districtId,
    project: g.key.project,
    sector: g.key.sector,
    centreId: g.key.centreId,
    name: g.name,
  };
}

/**
 * An official's area (READY layouts 3–5): four numbers, how children are doing, where they
 * need help, their progress, the list of the area's parts, and highlights. Every number is
 * worked out from the area's centres with the same rules as a centre's own page.
 */
@Component({
  selector: 'app-ready-area',
  imports: [
    Legend,
    MatButtonModule,
    MatIconModule,
    TranslocoPipe,
    ErrorState,
    PageHeader,
    StateMessage,
    ReadyDomains,
    ReadyOverview,
    ReadyTiles,
  ],
  template: `
    <app-page-header>
      <span pageTitle>{{ title() }}</span>
      <span pageSubtitle>{{ subtitle() }}</span>
      @if (data()) {
        <ng-container ngProjectAs="[pageActions]">
          <button mat-button type="button" (click)="refresh()">
            <mat-icon svgIcon="refresh" aria-hidden="true" />
            {{ 'common.refresh' | transloco }}
          </button>
          <button mat-stroked-button type="button" [disabled]="exporting()" (click)="download()">
            <mat-icon svgIcon="excel" aria-hidden="true" />
            {{ 'ready.report.button' | transloco }}
          </button>
        </ng-container>
      }
    </app-page-header>

    @if (loader.error(); as error) {
      <app-error-state [error]="error" (retry)="loader.reload()" />
    } @else if (!data()) {
      <div class="progress" role="status">
        @if (progress(); as p) {
          {{ 'ready.area.loading' | transloco: p }}
          <div class="track">
            <div class="fill" [style.width.%]="p.total ? (p.done / p.total) * 100 : 0"></div>
          </div>
        } @else {
          {{ 'common.loading' | transloco }}
        }
      </div>
    } @else if (!data()!.bundle.centres.length) {
      <app-state-message icon="location" [title]="'ready.area.empty' | transloco" />
    } @else {
      @let d = data()!;
      @if (d.bundle.failed) {
        <p class="note">{{ 'ready.area.failed' | transloco: { n: d.bundle.failed } }}</p>
      }
      <app-ready-tiles [tally]="d.tally" [selected]="sortBy()" (picked)="sort($event)" />
      <app-legend class="legend" [items]="legend" />

      <app-ready-overview
        [tally]="d.tally"
        [domains]="d.domains"
        hint="ready.hint.units"
        [level]="levelSelected()"
        [competency]="competencySelected()"
        (levelPicked)="pick({ kind: 'level', standing: $event })"
        (competencyPicked)="pick({ kind: 'competency', id: $event })"
      />

      <section class="card card--wide" id="ready-units">
        <div class="card-head">
          <h2>{{ 'ready.area.list.' + unitLevel() | transloco }}</h2>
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
                  <th>{{ 'ready.unit.' + unitLevel() | transloco }}</th>
                  @if (query().level === 'state') {
                    <th>{{ 'ready.unit.district' | transloco }}</th>
                  }
                  <th>{{ 'ready.lead.' + unitLevel() | transloco }}</th>
                  <th class="num">{{ 'ready.tiles.total' | transloco }}</th>
                  <th class="num">{{ 'ready.tiles.started' | transloco }}</th>
                  <th class="num">{{ 'ready.tiles.schoolReady' | transloco }}</th>
                  <th class="num">{{ 'ready.tiles.needHelp' | transloco }}</th>
                  @if (extraLabel(); as label) {
                    <th class="num">{{ label }}</th>
                  }
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (row of rows(); track row.name + row.key.districtId + row.key.centreId) {
                  <tr>
                    <td class="stack-head">
                      <button type="button" class="link" (click)="open.emit(target(row))">
                        {{ row.name }}
                      </button>
                    </td>
                    @if (query().level === 'state') {
                      <td [attr.data-label]="'ready.unit.district' | transloco">
                        {{ row.district }}
                      </td>
                    }
                    <td [attr.data-label]="'ready.lead.' + unitLevel() | transloco">
                      {{ row.lead || '–' }}
                    </td>
                    <td class="num" [attr.data-label]="'ready.tiles.total' | transloco">
                      {{ row.tally.children }}
                    </td>
                    <td class="num" [attr.data-label]="'ready.tiles.started' | transloco">
                      {{ row.tally.started }}
                    </td>
                    <td class="num" [attr.data-label]="'ready.tiles.schoolReady' | transloco">
                      {{ row.tally.schoolReady }}
                    </td>
                    <td class="num" [attr.data-label]="'ready.tiles.needHelp' | transloco">
                      <span [class.help-count]="row.tally.needHelp">{{ row.tally.needHelp }}</span>
                    </td>
                    @if (extraLabel(); as label) {
                      <td class="num" [attr.data-label]="label">
                        <strong>{{ extra(row) }}</strong>
                      </td>
                    }
                    <td class="num">
                      <button mat-button type="button" (click)="open.emit(target(row))">
                        {{ 'ready.view' | transloco }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="empty">{{ 'ready.area.noMatch' | transloco }}</p>
        }
      </section>

      <h2 class="section-title">{{ 'ready.highlights' | transloco }}</h2>
      <div class="grid grid--highlights">
        @for (h of highlights(); track h.id) {
          <section class="card" [class.card--span]="h.id === 'children'">
            <h2>{{ h.title }}</h2>
            @if (h.rows.length) {
              <div class="table-wrap">
                <table class="stack">
                  <thead>
                    <tr>
                      <th></th>
                      @for (c of h.columns; track $index; let i = $index) {
                        <th [class.num]="i >= h.text">{{ c }}</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of h.rows; track $index; let i = $index) {
                      <tr>
                        <td class="rank">{{ i + 1 }}</td>
                        @for (cell of r.before ?? []; track $index; let b = $index) {
                          <td [attr.data-label]="h.columns[b]">{{ cell }}</td>
                        }
                        <td class="stack-head">
                          @if (r.target; as t) {
                            <button type="button" class="link" (click)="open.emit(t)">
                              {{ r.name }}
                            </button>
                          } @else {
                            {{ r.name }}
                          }
                        </td>
                        @for (cell of r.cells; track $index; let i = $index) {
                          <td
                            [class.num]="i + 1 + (r.before?.length ?? 0) >= h.text"
                            [attr.data-label]="h.columns[i + 1 + (r.before?.length ?? 0)]"
                          >
                            {{ cell }}
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <p class="empty">{{ 'ready.highlight.empty' | transloco }}</p>
            }
          </section>
        }
        <app-ready-domains [tally]="d.tally" [domains]="d.domains" />
      </div>

      <section class="card card--wide">
        <h2>{{ 'ready.how.listsTitle' | transloco }}</h2>
        <ul class="how">
          <li>{{ 'ready.how.top' | transloco }}</li>
          <li>{{ 'ready.how.attention' | transloco }}</li>
          <li>{{ 'ready.how.domains' | transloco }}</li>
          <li>{{ 'ready.how.help' | transloco }}</li>
          <li>{{ 'ready.how.ready' | transloco }}</li>
          <li>{{ 'ready.how.level' | transloco }}</li>
        </ul>
      </section>
    }
  `,
  styleUrl: './ready.scss',
  styles: `
    .grid--highlights {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 460px), 1fr));
    }
    .card--span {
      grid-column: 1 / -1;
    }
    .grid--highlights th {
      white-space: normal;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadyAreaView {
  protected readonly legend = LEVELS_LEGEND;
  private readonly store = inject(ReadyStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly txt = inject(ReadyText);

  readonly query = input.required<AreaQuery>();
  /** The person in charge of the area shown, when the page knows it (the official's own area). */
  readonly lead = input('');
  readonly loaded = output<AreaInfo>();
  readonly open = output<OpenTarget>();

  protected readonly exporting = signal(false);
  protected readonly progress = signal<{ done: number; total: number } | null>(null);
  protected readonly sortBy = signal<TileId | null>(null);
  protected readonly filter = signal<UnitFilter | null>(null);

  protected readonly loader = createLoader(
    () =>
      forkJoin({
        bundle: this.store.area(this.query(), (done, total) => this.progress.set({ done, total })),
        domains: this.store.domains(),
      }),
    { lazy: true },
  );

  protected readonly unitLevel = computed(() => UNITS[this.query().level]);

  protected readonly data = computed(() => {
    const loaded = this.loader.data();
    if (!loaded) return null;
    const { bundle, domains } = loaded;
    const children = bundle.centres.flatMap((c) => c.children);
    return {
      bundle,
      domains,
      tally: tally(children, domains),
      group: (level: GroupLevel) => groupCentres(bundle.centres, level, domains, bundle.leads),
    };
  });

  protected readonly units = computed(() => this.data()?.group(this.unitLevel()) ?? []);

  protected readonly title = computed(() => {
    this.txt.lang();
    const info = this.data()?.bundle.info;
    const q = this.query();
    const name =
      q.level === 'sector'
        ? q.sector
        : q.level === 'project'
          ? q.project
          : q.level === 'district'
            ? info?.district?.name
            : info?.state?.name;
    return name || info?.name || this.txt.t(`ready.level.${q.level}`);
  });

  protected readonly subtitle = computed(() => {
    this.txt.lang();
    const d = this.data();
    const parts = [this.txt.t(`ready.level.${this.query().level}`)];
    if (d?.tally.lastDate) {
      parts.push(this.txt.t('ready.updated', { date: this.txt.date(d.tally.lastDate) }));
    }
    return parts.join(' · ');
  });

  protected readonly levelSelected = computed(() => {
    const f = this.filter();
    return f?.kind === 'level' ? f.standing : null;
  });
  protected readonly competencySelected = computed(() => {
    const f = this.filter();
    return f?.kind === 'competency' ? f.id : null;
  });

  protected readonly extraLabel = computed(() => {
    this.txt.lang();
    const f = this.filter();
    if (!f) return null;
    if (f.kind === 'level') return this.txt.level(f.standing);
    const c = this.data()
      ?.domains.flatMap((d) => d.competencies)
      .find((x) => x.id === f.id);
    return c ? this.txt.t('ready.filter.needHelpIn', { name: this.txt.competency(c) }) : null;
  });
  protected readonly filterLabel = computed(() => {
    this.txt.lang();
    const sort = this.sortBy();
    return (
      this.extraLabel() ??
      (sort ? this.txt.t('ready.sortedBy', { name: this.txt.t(`ready.tiles.${sort}`) }) : null)
    );
  });

  protected extra(g: Group): number {
    const f = this.filter();
    if (!f) return 0;
    return f.kind === 'level' ? g.tally.now[f.standing] : (g.tally.helpByCompetency.get(f.id) ?? 0);
  }

  protected readonly rows = computed(() => {
    let rows = [...this.units()];
    const f = this.filter();
    if (f) {
      rows = rows.filter((g) => this.extra(g) > 0).sort((a, b) => this.extra(b) - this.extra(a));
    }
    const sort = this.sortBy();
    if (sort && !f) {
      const value = (g: Group) =>
        sort === 'total'
          ? g.tally.children
          : sort === 'started'
            ? g.tally.started
            : sort === 'schoolReady'
              ? g.tally.schoolReady
              : g.tally.needHelp;
      rows.sort((a, b) => value(b) - value(a));
    }
    return rows;
  });

  protected readonly highlights = computed<Highlight[]>(() => {
    this.txt.lang();
    const d = this.data();
    if (!d) return [];
    const t = (key: string, p?: Record<string, unknown>) => this.txt.t(key, p);
    const level = this.query().level;
    const ready = (g: Group) => [String(g.tally.schoolReady), `${schoolReadyShare(g.tally)}%`];
    const top = (by: GroupLevel, withPlace?: 'sector' | 'project' | 'district'): Highlight => ({
      id: `top-${by}`,
      title: t(`ready.highlight.top.${by}`),
      text: withPlace ? 2 : 1,
      columns: [
        t(`ready.unit.${by}`),
        ...(withPlace ? [t(`ready.unit.${withPlace}`)] : []),
        t('levels.schoolReady.label'),
        t('ready.highlight.readyShare'),
      ],
      rows: topBySchoolReady(d.group(by)).map((g) => ({
        name: g.name,
        cells: [...(withPlace ? [g[withPlace]] : []), ...ready(g)],
        target: targetOf(g),
      })),
    });
    const attention = (by: GroupLevel, withPlace?: 'district'): Highlight => ({
      id: `attention-${by}`,
      title: t(`ready.highlight.attention.${by}`),
      text: withPlace ? 2 : 1,
      columns: [
        t(`ready.unit.${by}`),
        ...(withPlace ? [t(`ready.unit.${withPlace}`)] : []),
        t('ready.highlight.helpShare'),
        ...(by === 'center' ? [t('ready.report.lastUpdated')] : []),
      ],
      rows: topByNeedHelp(d.group(by)).map((g) => ({
        name: g.name,
        cells: [
          ...(withPlace ? [g[withPlace]] : []),
          `${needHelpShare(g.tally)}%`,
          ...(by === 'center' ? [this.txt.date(g.tally.lastDate)] : []),
        ],
        target: targetOf(g),
      })),
    });
    switch (level) {
      case 'sector': {
        const centres = d.bundle.centres;
        const children: Highlight = {
          id: 'children',
          title: t('ready.mostHelp.title'),
          text: 3,
          columns: [
            t('ready.unit.center'),
            t('ready.report.childName'),
            t('ready.report.competency'),
          ],
          rows: childrenMostHelp(centres.flatMap((c) => c.children)).map((c) => {
            const centre = centres.find((x) => x.id === c.centreId);
            return {
              before: [centre?.name ?? ''],
              name: c.child.name,
              cells: [c.help.map((r) => this.txt.competency(r.competency)).join(', ')],
              target: centre
                ? {
                    districtId: centre.districtId,
                    project: centre.project,
                    sector: centre.sector,
                    centreId: centre.id,
                    childId: c.child.id,
                    name: centre.name,
                  }
                : null,
            };
          }),
        };
        return [top('center'), attention('center'), children];
      }
      case 'project':
        return [top('sector'), top('center', 'sector'), attention('center')];
      case 'district':
        return [top('project'), top('center', 'project'), attention('center')];
      case 'state':
        return [
          top('district'),
          top('project', 'district'),
          top('center', 'district'),
          attention('district'),
          attention('center', 'district'),
        ];
    }
  });

  constructor() {
    effect(() => {
      this.query();
      untracked(() => {
        this.loader.clear();
        this.progress.set(null);
        this.filter.set(null);
        this.sortBy.set(null);
        this.loader.reload();
      });
    });
    effect(() => {
      const info = this.data()?.bundle.info;
      if (info) untracked(() => this.loaded.emit(info));
    });
  }

  protected target(g: Group): OpenTarget {
    return targetOf(g);
  }

  protected sort(id: TileId): void {
    this.filter.set(null);
    this.sortBy.set(this.sortBy() === id ? null : id);
    this.scrollToList();
  }

  protected pick(next: UnitFilter): void {
    const same = JSON.stringify(this.filter()) === JSON.stringify(next);
    this.sortBy.set(null);
    this.filter.set(same ? null : next);
    this.scrollToList();
  }

  private scrollToList(): void {
    setTimeout(() => {
      const list = this.host.nativeElement.querySelector('#ready-units');
      if (list) scrollToElement(list);
    });
  }

  protected refresh(): void {
    this.store.clear();
    this.loader.clear();
    this.progress.set(null);
    this.loader.reload();
  }

  /** A sector opened from above has its supervisor among the loaded leads. */
  private leadOf(leads: ReadonlyMap<string, string>): string {
    const q = this.query();
    const known = q.level === 'sector' ? leads.get(leadKey('sector', q)) : undefined;
    return known || this.lead();
  }

  protected async download(): Promise<void> {
    const d = this.data();
    if (!d || this.exporting()) return;
    this.exporting.set(true);
    try {
      const sheets = areaSheets(
        {
          info: { ...d.bundle.info, level: this.query().level },
          lead: this.leadOf(d.bundle.leads),
          centres: d.bundle.centres,
          domains: d.domains,
          leads: d.bundle.leads,
          tally: d.tally,
        },
        this.txt,
        toIsoDate(),
      );
      await this.txt.download(sheets, this.title());
    } finally {
      this.exporting.set(false);
    }
  }
}
