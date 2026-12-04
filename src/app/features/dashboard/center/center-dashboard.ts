import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { forkJoin, map } from 'rxjs';

import { CompetencyApi } from '@core/api/competency-api';
import { DashboardApi } from '@core/api/dashboard-api';
import { CatalogText } from '@core/catalog/catalog-text';
import { LanguageService } from '@core/i18n/language';
import type { SessionNumber } from '@core/models/assessment';
import { NotifyService } from '@core/notify/notify';
import { formatIsoDate, toIsoDate } from '@core/util/dates';
import { createLoader } from '@shared/loader';
import { scrollToElement } from '@shared/scroll';
import { ErrorState } from '@shared/ui/error-state';
import { PageHeader } from '@shared/ui/page-header';
import { Skeleton } from '@shared/ui/skeleton';
import { StateMessage } from '@shared/ui/state-message';

import { centerSheets, downloadSheets } from '../dashboard-export';
import { CenterIndex, assessedShare, centerView, childReport } from '../model/center-model';
import { READY_SHARE, pickSessions, selection, sessionsKey } from '../model/sessions';
import { type DashTab, DashTabs } from '../parts/dash-tabs';
import { SessionSelect } from '../parts/session-select';
import { type Stat, StatsStrip } from '../parts/stats-strip';
import { ChildReport } from './child-report';
import { CHILD_FILTERS, type ChildFilter, ChildrenTab } from './children-tab';
import { OverviewTab } from './overview-tab';
import { SkillsTab } from './skills-tab';

type CenterTab = 'overview' | 'children' | 'skills';

/**
 * One Anganwadi centre, built for a phone: the sessions to show, the headline numbers in one
 * strip, then one tab at a time (overview, children, skills). Workers see their own centre;
 * supervisors and officials open it from their area (`official`). Loads with one request
 * (GET /dashboard/center/{id}).
 */
@Component({
  selector: 'app-center-dashboard',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    TranslocoPipe,
    ErrorState,
    PageHeader,
    Skeleton,
    StateMessage,
    ChildReport,
    ChildrenTab,
    DashTabs,
    OverviewTab,
    SessionSelect,
    SkillsTab,
    // StatsStrip,
  ],
  templateUrl: './center-dashboard.html',
  styleUrl: './center-dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CenterDashboard {
  private readonly api = inject(DashboardApi);
  private readonly competencyApi = inject(CompetencyApi);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly catalog = inject(CatalogText);
  private readonly notify = inject(NotifyService);

  readonly centerId = input.required<number>();
  /** `worker`: the centre's own worker (or an administrator); `official`: opened from an area. */
  readonly mode = input<'worker' | 'official'>('worker');
  /**
   * Query parameters: the sessions shown ("1,2"), the tab, the child whose report is open, the
   * children tab's filter (when coming back from assessing a child), and `show=pending` to open
   * the report at the skills still to assess.
   */
  readonly sessions = input<string | undefined>();
  readonly tab = input<string | undefined>();
  readonly child = input<string | undefined>();
  readonly filter = input<string | undefined>();
  readonly show = input<string | undefined>();
  /** Shown as the title until the centre has loaded (e.g. the name it was opened from). */
  readonly fallbackName = input<string | null>(null);
  /** The centre's name once loaded (for breadcrumbs). */
  readonly loaded = output<string>();

  protected readonly exporting = signal(false);

  protected readonly loader = createLoader(
    () =>
      forkJoin({
        data: this.api.center(this.centerId()),
        domains: this.competencyApi.domains(),
      }).pipe(map(({ data, domains }) => new CenterIndex(data, domains))),
    { lazy: true },
  );

  protected readonly index = computed(() => this.loader.data() ?? null);
  protected readonly center = computed(() => this.index()?.data.center ?? null);

  /** Sessions with results that less than half the children have been assessed in yet. */
  protected readonly underway = computed(() => {
    const index = this.index();
    return index ? index.sessions.filter((s) => assessedShare(index, s) < READY_SHARE) : [];
  });
  protected readonly chosen = computed(() => {
    const index = this.index();
    return index
      ? pickSessions(index.sessions, this.sessions(), (s) => assessedShare(index, s))
      : null;
  });
  protected readonly view = computed(() => {
    const index = this.index();
    const chosen = this.chosen();
    return index && chosen ? centerView(index, chosen) : null;
  });

  protected readonly childId = computed(() => {
    const id = Number(this.child());
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  protected readonly report = computed(() => {
    const index = this.index();
    const chosen = this.chosen();
    const id = this.childId();
    return index && chosen && id !== null ? childReport(index, chosen, id) : null;
  });

  protected readonly tabs = computed<DashTab[]>(() => {
    this.language.current();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { id: 'overview', label: t('dashboard.tabs.overview'), icon: 'dashboard' },
      {
        id: 'children',
        label: t('dashboard.tabs.children'),
        icon: 'children',
        badge: this.view()?.support.length ?? null,
      },
      { id: 'skills', label: t('dashboard.tabs.skills'), icon: 'domains' },
    ];
  });
  protected readonly activeTab = computed<CenterTab>(() => {
    const asked = this.tab();
    return this.tabs().some((t) => t.id === asked) ? (asked as CenterTab) : 'overview';
  });

  /** Opens on the filter asked for, or else on the children who need help, when there are any. */
  protected readonly childFilter = linkedSignal<ChildFilter>(() => {
    const asked = this.filter();
    if (asked && (CHILD_FILTERS as readonly string[]).includes(asked)) return asked as ChildFilter;
    return this.view()?.support.length ? 'help' : 'all';
  });

  protected readonly stats = computed<Stat[]>(() => {
    this.language.current();
    const view = this.view();
    if (!view) return [];
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate(key, params);
    const g = view.glance;
    const progress = g.progress;
    return [
      { id: 'children', value: String(g.children), label: t('dashboard.stats.children') },
      {
        id: 'assessed',
        value: `${g.complete}/${g.children}`,
        label: t('dashboard.stats.assessed', { n: g.session }),
        detail: g.partial ? t('dashboard.stats.partly', { n: g.partial }) : undefined,
        detailTone: 'warning',
        tone: g.complete < g.children ? 'warning' : 'success',
        action: g.complete < g.children,
      },
      progress
        ? {
            id: 'better',
            value: String(progress.up),
            detail: progress.down ? t('dashboard.stats.lower', { n: progress.down }) : undefined,
            detailTone: 'danger',
            label: t('dashboard.stats.better', { n: view.chosen.from }),
            tone: 'success',
            action: progress.up > 0,
          }
        : { id: 'better', value: '–', label: t('dashboard.stats.betterLater') },
      {
        id: 'help',
        value: String(g.needHelp),
        label: t('dashboard.stats.needHelp'),
        tone: g.needHelp ? 'danger' : 'success',
        action: g.needHelp > 0,
      },
    ];
  });

  protected readonly title = computed(() => {
    this.language.current();
    return this.mode() === 'worker'
      ? this.transloco.translate('dashboard.title')
      : (this.center()?.name ?? this.fallbackName() ?? '');
  });

  /** The child whose report was last scrolled to its skills still to assess (once each). */
  private scrolledToPending: number | null = null;

  constructor() {
    effect(() => {
      const report = this.report();
      if (this.show() !== 'pending') {
        this.scrolledToPending = null;
        return;
      }
      if (!report || this.scrolledToPending === report.child.id) return;
      this.scrolledToPending = report.child.id;
      afterNextRender(
        {
          write: () => {
            const pending = this.host.nativeElement.querySelector('#report-pending');
            if (pending) scrollToElement(pending);
          },
        },
        { injector: this.injector },
      );
    });
    effect(() => {
      this.centerId();
      untracked(() => {
        // Never show the previous centre's figures under the next centre's name.
        this.loader.clear();
        this.loader.reload();
      });
    });
    effect(() => {
      const name = this.center()?.name;
      if (name) untracked(() => this.loaded.emit(name));
    });
  }

  private go(queryParams: Record<string, string | number | null>, replace: boolean): void {
    void this.router.navigate([], {
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: replace,
      scroll: replace ? 'manual' : undefined,
    });
  }

  protected setSessions(sessions: SessionNumber[]): void {
    const chosen = selection(sessions);
    if (chosen) this.go({ sessions: sessionsKey(chosen) }, true);
  }

  protected setTab(tab: string): void {
    this.go({ tab: tab === 'overview' ? null : tab }, true);
  }

  /** The strip's "need help", "assessed" and "better" open the matching list of children. */
  protected showStat(id: string): void {
    const filters: Record<string, ChildFilter> = {
      help: 'help',
      assessed: 'pending',
      better: 'better',
    };
    if (!filters[id]) return;
    this.childFilter.set(filters[id]);
    this.setTab('children');
  }

  /**
   * The filter goes in the address too: coming back from an assessment started in the report
   * shows the same list. With `toPending`, the report opens at the skills still to assess.
   */
  protected openChild(id: number, toPending = false): void {
    void this.router.navigate([], {
      queryParams: { child: id, filter: this.childFilter(), show: toPending ? 'pending' : null },
      queryParamsHandling: 'merge',
      // The report scrolls to those skills itself, once it is shown.
      scroll: toPending ? 'manual' : undefined,
    });
  }

  protected closeChild(): void {
    this.go({ child: null, show: null }, false);
  }

  protected async export(): Promise<void> {
    const index = this.index();
    const view = this.view();
    if (!index || !view || this.exporting()) return;
    this.exporting.set(true);
    const locale = this.language.locale();
    const today = toIsoDate();
    try {
      const sheets = centerSheets(
        { index, view, today },
        {
          t: (key, params) => this.transloco.translate(key, params),
          competencyName: (competency) => this.catalog.competencyName(competency),
          domainName: (domain) => this.catalog.domainName(domain),
          formatDate: (iso) => (iso ? formatIsoDate(iso, locale, 'medium') : ''),
        },
      );
      await downloadSheets(sheets, index.data.center.name || 'centre', today);
      this.notify.success('dashboard.exported');
    } catch (error) {
      console.error(error);
      this.notify.errorKey('dashboard.exportFailed');
    } finally {
      this.exporting.set(false);
    }
  }
}
