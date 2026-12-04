import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { toId } from '@core/api/parse';
import { SessionStore } from '@core/auth/session';
import { LanguageService } from '@core/i18n/language';
import { AREA_LEVELS, type AreaInfo, type AreaLevel, type AreaQuery } from '@core/models/dashboard';
import type { RoleName } from '@core/models/role';
import { PageHeader } from '@shared/ui/page-header';
import { StateMessage } from '@shared/ui/state-message';

import { CenterDashboard } from '../center/center-dashboard';
import type { UnitView } from '../model/area-model';
import { AreaDashboard } from './area-dashboard';

/** The level each official's dashboard opens at. */
const OWN_LEVEL: Partial<Record<RoleName, AreaLevel>> = {
  stateofficial: 'state',
  dpo: 'district',
  cdpo: 'project',
  supervisor: 'sector',
};

type Params = Record<
  'district' | 'project' | 'sector' | 'center' | 'child' | 'tab',
  string | number | null
>;

interface Crumb {
  label: string;
  params: Partial<Params>;
}

const CLEARED: Params = {
  district: null,
  project: null,
  sector: null,
  center: null,
  child: null,
  tab: null,
};

/**
 * /supervisor, /cdpo, /dpo, /state: the official's own area, and below it whatever they open,
 * down to one centre and one child. Where they are lives in the address (?sector=…&center=…),
 * so the phone's Back button and shared links work.
 */
@Component({
  selector: 'app-area-dashboard-page',
  imports: [
    RouterLink,
    MatIconModule,
    TranslocoPipe,
    PageHeader,
    StateMessage,
    AreaDashboard,
    CenterDashboard,
  ],
  template: `
    <div class="page">
      @if (crumbs().length > 1) {
        <nav class="crumbs" [attr.aria-label]="'dashboard.area.crumbs' | transloco">
          <ol>
            @for (crumb of crumbs(); track $index; let last = $last) {
              <li>
                @if (last && !child()) {
                  <span aria-current="page">{{ crumb.label }}</span>
                } @else {
                  <a [routerLink]="[]" [queryParams]="crumb.params" queryParamsHandling="merge">{{
                    crumb.label
                  }}</a>
                  @if (!last) {
                    <mat-icon svgIcon="chevron-right" aria-hidden="true" />
                  }
                }
              </li>
            }
          </ol>
        </nav>
      }

      @if (missing(); as level) {
        <app-page-header>
          <span pageTitle>{{ 'dashboard.title' | transloco }}</span>
        </app-page-header>
        <app-state-message
          icon="location"
          tone="error"
          [title]="
            'dashboard.area.noArea'
              | transloco: { level: ('dashboard.area.level.' + level | transloco) }
          "
        />
      } @else if (centerId(); as id) {
        <app-center-dashboard
          [centerId]="id"
          mode="official"
          [sessions]="sessions()"
          [tab]="tab()"
          [child]="child()"
          (loaded)="centerName.set($event)"
        />
      } @else if (query(); as q) {
        <app-area-dashboard
          [query]="q"
          [sessions]="sessions()"
          [tab]="tab()"
          [ownArea]="q.level === ownLevel()"
          (loaded)="areaInfo.set($event)"
          (opened)="open($event)"
        />
      }
    </div>
  `,
  styles: `
    .crumbs {
      margin-bottom: var(--space-3);

      ol {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        min-width: 0;
      }
      a {
        display: inline-flex;
        align-items: center;
        min-height: 36px;
        color: var(--color-secondary-strong);
        font-weight: 600;
        text-decoration: none;

        &:hover {
          text-decoration: underline;
        }
      }
      span {
        color: var(--color-text-muted);
        font-weight: 600;
      }
      mat-icon {
        width: 18px;
        height: 18px;
        color: var(--color-text-muted);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AreaDashboardPage {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);

  /** Query parameters: where the official has gone below their own area. */
  readonly district = input<string>();
  readonly project = input<string>();
  readonly sector = input<string>();
  readonly center = input<string>();
  readonly child = input<string>();
  readonly sessions = input<string>();
  readonly tab = input<string>();

  protected readonly areaInfo = signal<AreaInfo | null>(null);
  protected readonly centerName = signal<string | null>(null);

  protected readonly ownLevel = computed<AreaLevel>(
    () => OWN_LEVEL[this.session.primaryRole() ?? 'stateofficial'] ?? 'state',
  );

  /** The official's own area, from their account. */
  private readonly own = computed<AreaQuery>(() => {
    const user = this.session.user();
    return {
      level: this.ownLevel(),
      stateId: user?.state_id ?? null,
      districtId: user?.district_id ?? null,
      project: user?.project?.trim() || null,
      sector: user?.sector?.trim() || null,
    };
  });

  /** The first part of the area the account is missing, if any. */
  protected readonly missing = computed<AreaLevel | null>(() => {
    const own = this.own();
    const depth = AREA_LEVELS.indexOf(own.level);
    if (depth === 0 && own.stateId == null) return 'state';
    if (depth >= 1 && own.districtId == null) return 'district';
    if (depth >= 2 && !own.project) return 'project';
    if (depth >= 3 && !own.sector) return 'sector';
    return null;
  });

  /** The area shown: the own area, narrowed by the address. Equal values keep the same object,
   * so choosing other sessions doesn't load the area again. */
  protected readonly query = computed<AreaQuery>(
    () => {
      let query = this.own();
      const districtId = toId(this.district());
      if (query.level === 'state' && districtId !== null) {
        query = { ...query, level: 'district', districtId };
      }
      const project = this.project()?.trim();
      if (query.level === 'district' && project) query = { ...query, level: 'project', project };
      const sector = this.sector()?.trim();
      if (query.level === 'project' && sector) query = { ...query, level: 'sector', sector };
      return query;
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  /** A centre opened from a sector. */
  protected readonly centerId = computed(() =>
    this.query().level === 'sector' ? toId(this.center()) : null,
  );

  protected readonly crumbs = computed<Crumb[]>(() => {
    this.language.current();
    const t = (key: string) => this.transloco.translate(key);
    const own = this.ownLevel();
    const query = this.query();
    const info = this.areaInfo();
    const from = AREA_LEVELS.indexOf(own);
    const to = AREA_LEVELS.indexOf(query.level);
    const crumbs: Crumb[] = [];
    for (let i = from; i <= to; i++) {
      const level = AREA_LEVELS[i];
      const isOwn = i === from;
      switch (level) {
        case 'state':
          crumbs.push({
            label: info?.state?.name || t('dashboard.area.level.state'),
            params: CLEARED,
          });
          break;
        case 'district':
          crumbs.push({
            label: info?.district?.name || t('dashboard.area.level.district'),
            params: isOwn ? CLEARED : { ...CLEARED, district: query.districtId ?? null },
          });
          break;
        case 'project':
          crumbs.push({
            label: query.project ?? t('dashboard.area.level.project'),
            params: isOwn
              ? CLEARED
              : { project: query.project, sector: null, center: null, child: null, tab: null },
          });
          break;
        case 'sector':
          crumbs.push({
            label: query.sector ?? t('dashboard.area.level.sector'),
            params: isOwn
              ? CLEARED
              : { sector: query.sector, center: null, child: null, tab: null },
          });
          break;
      }
    }
    const centerId = this.centerId();
    if (centerId !== null) {
      crumbs.push({
        label: this.centerName() ?? t('dashboard.area.unit.center'),
        params: { center: centerId, child: null, tab: null },
      });
    }
    return crumbs;
  });

  protected open(view: UnitView): void {
    const key = view.unit.key;
    // The level below opens on its first tab; the chosen sessions stay.
    const params: Partial<Params> = { child: null, tab: null };
    switch (this.query().level) {
      case 'sector':
        if (key.centerId === null) return;
        this.centerName.set(view.unit.name);
        params.center = key.centerId;
        break;
      case 'project':
        params.sector = key.sector ?? view.unit.name;
        params.center = null;
        break;
      case 'district':
        params.project = key.project ?? view.unit.name;
        params.sector = null;
        params.center = null;
        break;
      case 'state':
        if (key.districtId === null) return;
        params.district = key.districtId;
        params.project = null;
        params.sector = null;
        params.center = null;
        break;
    }
    void this.router.navigate([], { queryParams: params, queryParamsHandling: 'merge' });
  }
}
