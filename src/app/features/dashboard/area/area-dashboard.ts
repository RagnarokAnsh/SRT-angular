import {
  ChangeDetectionStrategy,
  Component,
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
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { forkJoin } from 'rxjs';

import { CompetencyApi } from '@core/api/competency-api';
import { DashboardApi } from '@core/api/dashboard-api';
import { CatalogText } from '@core/catalog/catalog-text';
import { LanguageService } from '@core/i18n/language';
import type { SessionNumber } from '@core/models/assessment';
import type { AreaInfo, AreaQuery } from '@core/models/dashboard';
import { NotifyService } from '@core/notify/notify';
import { formatIsoDate, toIsoDate } from '@core/util/dates';
import { createLoader } from '@shared/loader';
import { ErrorState } from '@shared/ui/error-state';
import { PageHeader } from '@shared/ui/page-header';
import { Skeleton } from '@shared/ui/skeleton';
import { StateMessage } from '@shared/ui/state-message';

import { areaSheets, downloadSheets } from '../dashboard-export';
import { type UnitView, areaAssessedShare, areaSessions, buildAreaView } from '../model/area-model';
import { READY_SHARE, pickSessions, selection, sessionsKey } from '../model/sessions';
import { percent } from '../model/levels';
import { formatShare } from '../parts/level-share';
import { type DashTab, DashTabs } from '../parts/dash-tabs';
import { SessionSelect } from '../parts/session-select';
import { type Stat, StatsStrip } from '../parts/stats-strip';
import { ProgressTab } from './progress-tab';
import { type UnitFilter, UnitsTab } from './units-tab';

type AreaTab = 'units' | 'progress';

/**
 * An area (a supervisor's sector, a CDPO's project, a district or a state), built for a
 * phone: the sessions to show, the headline numbers in one strip, then one tab at a time
 * (its units and which need support, in which skills; progress and gaps). Loads with one
 * request (GET /dashboard/area). Opening a unit is left to the page.
 */
@Component({
  selector: 'app-area-dashboard',
  imports: [
    MatButtonModule,
    MatIconModule,
    TranslocoPipe,
    ErrorState,
    PageHeader,
    Skeleton,
    StateMessage,
    DashTabs,
    ProgressTab,
    SessionSelect,
    StatsStrip,
    UnitsTab,
  ],
  templateUrl: './area-dashboard.html',
  styleUrl: './area-dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AreaDashboard {
  private readonly api = inject(DashboardApi);
  private readonly competencyApi = inject(CompetencyApi);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly catalog = inject(CatalogText);
  private readonly notify = inject(NotifyService);

  readonly query = input.required<AreaQuery>();
  /** Query parameters: the sessions shown ("1,2") and the tab. */
  readonly sessions = input<string | undefined>();
  readonly tab = input<string | undefined>();
  /** The user's own area (not one they opened): a 404 there means the reports aren't live yet. */
  readonly ownArea = input(false);
  /** The area's names, once loaded (for breadcrumbs). */
  readonly loaded = output<AreaInfo>();
  /** A unit was chosen: the page opens it. */
  readonly opened = output<UnitView>();

  protected readonly exporting = signal(false);

  protected readonly loader = createLoader(
    () => forkJoin({ data: this.api.area(this.query()), domains: this.competencyApi.domains() }),
    { lazy: true },
  );

  protected readonly data = computed(() => this.loader.data()?.data ?? null);
  protected readonly domains = computed(() => this.loader.data()?.domains ?? []);
  protected readonly available = computed(() => {
    const data = this.data();
    return data ? areaSessions(data) : [];
  });
  protected readonly underway = computed(() => {
    const data = this.data();
    return data ? this.available().filter((s) => areaAssessedShare(data, s) < READY_SHARE) : [];
  });
  protected readonly chosen = computed(() => {
    const data = this.data();
    return data
      ? pickSessions(this.available(), this.sessions(), (s) => areaAssessedShare(data, s))
      : null;
  });
  protected readonly view = computed(() => {
    const data = this.data();
    const chosen = this.chosen();
    return data && chosen ? buildAreaView(data, this.domains(), chosen) : null;
  });

  protected readonly notReady = computed(
    () => this.ownArea() && this.loader.error()?.kind === 'notFound',
  );

  protected readonly subtitle = computed(() => {
    this.language.current();
    const area = this.data()?.area;
    if (!area) return '';
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate(key, params);
    const parts = [t(`dashboard.area.level.${area.level}`)];
    if (area.level === 'sector' && area.project) {
      parts.push(t('dashboard.area.in.project', { name: area.project }));
    }
    if ((area.level === 'sector' || area.level === 'project') && area.district?.name) {
      parts.push(t('dashboard.area.in.district', { name: area.district.name }));
    }
    if (area.level === 'district' && area.state?.name) {
      parts.push(t('dashboard.area.in.state', { name: area.state.name }));
    }
    return parts.join(' · ');
  });

  protected readonly tabs = computed<DashTab[]>(() => {
    this.language.current();
    const data = this.data();
    const t = (key: string) => this.transloco.translate(key);
    return [
      {
        id: 'units',
        label: t(`dashboard.area.tabs.${data?.unitLevel ?? 'center'}`),
        icon: data?.unitLevel === 'center' ? 'center' : 'location',
        badge: this.view()?.needSupport.length ?? null,
      },
      { id: 'progress', label: t('dashboard.tabs.progress'), icon: 'timeline' },
    ];
  });
  protected readonly activeTab = computed<AreaTab>(() => {
    return this.tab() === 'progress' ? 'progress' : 'units';
  });

  /** Opens on the units that need support, when there are any. */
  protected readonly unitFilter = linkedSignal<UnitFilter>(() =>
    this.view()?.needSupport.length ? 'support' : 'all',
  );

  protected readonly stats = computed<Stat[]>(() => {
    this.language.current();
    const view = this.view();
    const data = this.data();
    if (!view || !data) return [];
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate(key, params);
    const { beginning } = view.totals;
    // In percentage points, as shown; fewer at Beginning is the good way.
    const delta =
      beginning.to !== null && beginning.from !== null
        ? percent(beginning.to, 1) - percent(beginning.from, 1)
        : null;
    return [
      {
        id: 'units',
        value: String(view.totals.units),
        label: t(`dashboard.area.tabs.${data.unitLevel}`),
      },
      { id: 'children', value: String(view.totals.children), label: t('dashboard.stats.children') },
      {
        id: 'assessed',
        value: `${view.totals.coverage.percent}%`,
        label: t('dashboard.stats.assessed', { n: view.chosen.to }),
      },
      {
        id: 'beginning',
        value: beginning.to === null ? '–' : formatShare(beginning.to),
        detail:
          delta === null
            ? undefined
            : t('dashboard.share.pointsShort', {
                n: `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${Math.abs(delta)}`,
              }),
        detailTone: delta === null || delta === 0 ? 'neutral' : delta < 0 ? 'success' : 'danger',
        label: t('dashboard.stats.beginning'),
      },
      {
        id: 'support',
        value: String(view.needSupport.length),
        label: t('dashboard.stats.needSupport'),
        tone: view.needSupport.length ? 'danger' : 'success',
        action: view.needSupport.length > 0,
      },
    ];
  });

  constructor() {
    effect(() => {
      this.query();
      untracked(() => {
        this.loader.clear();
        this.loader.reload();
      });
    });
    effect(() => {
      const area = this.data()?.area;
      if (area) untracked(() => this.loaded.emit(area));
    });
  }

  private go(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
      scroll: 'manual',
    });
  }

  protected setSessions(sessions: SessionNumber[]): void {
    const chosen = selection(sessions);
    if (chosen) this.go({ sessions: sessionsKey(chosen) });
  }

  protected setTab(tab: string): void {
    this.go({ tab: tab === 'units' ? null : tab });
  }

  /** The strip's "need support" opens the list of units that need it. */
  protected showStat(id: string): void {
    if (id !== 'support') return;
    this.unitFilter.set('support');
    this.setTab('units');
  }

  protected async export(): Promise<void> {
    const data = this.data();
    const view = this.view();
    if (!data || !view || this.exporting()) return;
    this.exporting.set(true);
    const locale = this.language.locale();
    const today = toIsoDate();
    try {
      const sheets = areaSheets(
        { area: data.area, unitLevel: data.unitLevel, view, domains: this.domains(), today },
        {
          t: (key, params) => this.transloco.translate(key, params),
          competencyName: (competency) => this.catalog.competencyName(competency),
          domainName: (domain) => this.catalog.domainName(domain),
          formatDate: (iso) => (iso ? formatIsoDate(iso, locale, 'medium') : ''),
        },
      );
      await downloadSheets(sheets, data.area.name || data.area.level, today);
      this.notify.success('dashboard.exported');
    } catch (error) {
      console.error(error);
      this.notify.errorKey('dashboard.exportFailed');
    } finally {
      this.exporting.set(false);
    }
  }
}
