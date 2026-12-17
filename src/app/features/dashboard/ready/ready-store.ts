import { Injectable, inject } from '@angular/core';
import {
  type Observable,
  catchError,
  forkJoin,
  from,
  map,
  mergeMap,
  of,
  shareReplay,
  switchMap,
  tap,
  toArray,
} from 'rxjs';

import { CompetencyApi } from '@core/api/competency-api';
import { DashboardApi } from '@core/api/dashboard-api';
import type { Domain } from '@core/models/competency';
import {
  AREA_LEVELS,
  type AreaDashboardData,
  type AreaInfo,
  type AreaQuery,
  type AreaUnit,
  type CenterDashboardData,
} from '@core/models/dashboard';

import { type AreaBundle, type GroupLevel, centresIn, leadKey } from './area';
import { type CentrePlace, centreSummary } from './rules';

/** Requests in flight at once while an area's centres load. */
const AREA_CONCURRENCY = 3;
const CENTRE_CONCURRENCY = 6;

interface CentreRef {
  id: number;
  place: CentrePlace;
}

export type Progress = (done: number, total: number) => void;

const queryKey = (q: AreaQuery) =>
  JSON.stringify([
    q.level,
    q.stateId ?? null,
    q.districtId ?? null,
    q.project ?? null,
    q.sector ?? null,
  ]);

/**
 * Loads what the READY dashboards show: one centre (GET /dashboard/center/{id}), or every centre
 * of an area. For an area, the area endpoint is walked down to its centres (state → districts →
 * projects → sectors → centres), and each centre is loaded and counted here with the same rules
 * as the centre's own page, so an area's numbers are always the sum of its centres'. Answers are
 * kept until the page is reloaded, so going back and forth doesn't load them again.
 */
@Injectable({ providedIn: 'root' })
export class ReadyStore {
  private readonly api = inject(DashboardApi);
  private readonly competencyApi = inject(CompetencyApi);

  private domains$: Observable<Domain[]> | null = null;
  private readonly centres = new Map<number, Observable<CenterDashboardData>>();
  private readonly areas = new Map<string, { query: AreaQuery; bundle: AreaBundle }>();

  domains(): Observable<Domain[]> {
    this.domains$ ??= this.competencyApi
      .domains()
      .pipe(tap({ error: () => (this.domains$ = null) }), shareReplay(1));
    return this.domains$;
  }

  centre(id: number): Observable<CenterDashboardData> {
    let request = this.centres.get(id);
    if (!request) {
      request = this.api
        .center(id)
        .pipe(tap({ error: () => this.centres.delete(id) }), shareReplay(1));
      this.centres.set(id, request);
    }
    return request;
  }

  /** Forgets everything loaded, e.g. to see results recorded since. */
  clear(): void {
    this.domains$ = null;
    this.centres.clear();
    this.areas.clear();
  }

  area(query: AreaQuery, progress?: Progress): Observable<AreaBundle> {
    const cached = this.areas.get(queryKey(query))?.bundle ?? this.fromWider(query);
    if (cached) return of(cached);
    const leads = new Map<string, string>();
    let info: AreaInfo | null = null;
    return forkJoin({
      domains: this.domains(),
      refs: this.walk(query, leads, (area) => (info ??= area)),
    }).pipe(
      switchMap(({ domains, refs }) => {
        let done = 0;
        progress?.(0, refs.length);
        return from(refs).pipe(
          mergeMap(
            (ref) =>
              this.centre(ref.id).pipe(
                map((data) => centreSummary(data, domains, ref.place)),
                catchError(() => of(null)),
                tap(() => progress?.(++done, refs.length)),
              ),
            CENTRE_CONCURRENCY,
          ),
          toArray(),
        );
      }),
      map((summaries) => {
        const bundle: AreaBundle = {
          info: info ?? fallbackInfo(query),
          centres: summaries.filter((s) => s !== null).sort((a, b) => a.name.localeCompare(b.name)),
          leads,
          failed: summaries.filter((s) => s === null).length,
        };
        this.areas.set(queryKey(query), { query, bundle });
        return bundle;
      }),
    );
  }

  /** A narrower area of one already loaded (a CDPO opening one of their sectors). */
  private fromWider(query: AreaQuery): AreaBundle | null {
    const depth = AREA_LEVELS.indexOf(query.level);
    for (const { query: wide, bundle } of this.areas.values()) {
      const wideDepth = AREA_LEVELS.indexOf(wide.level);
      if (wideDepth >= depth) continue;
      if (wideDepth >= 1 && wide.districtId !== query.districtId) continue;
      if (wideDepth >= 2 && norm(wide.project) !== norm(query.project)) continue;
      if (wide.stateId != null && query.stateId != null && wide.stateId !== query.stateId) continue;
      const centres = centresIn(bundle.centres, {
        districtId: depth >= 1 ? query.districtId : null,
        project: depth >= 2 ? query.project : null,
        sector: depth >= 3 ? query.sector : null,
      });
      const district = centres[0]
        ? { id: centres[0].districtId ?? query.districtId ?? 0, name: centres[0].district }
        : bundle.info.district;
      const info: AreaInfo = {
        level: query.level,
        name:
          query.level === 'sector'
            ? (query.sector ?? '')
            : query.level === 'project'
              ? (query.project ?? '')
              : (district?.name ?? ''),
        state: bundle.info.state,
        district: depth >= 1 ? district : null,
        project: depth >= 2 ? (query.project ?? null) : null,
        sector: depth >= 3 ? (query.sector ?? null) : null,
      };
      return { info, centres, leads: bundle.leads, failed: 0 };
    }
    return null;
  }

  /** Every centre of the area, with where it is and who works there. */
  private walk(
    query: AreaQuery,
    leads: Map<string, string>,
    seen?: (info: AreaInfo) => void,
  ): Observable<CentreRef[]> {
    return this.api.area(query).pipe(
      mergeMap((data: AreaDashboardData) => {
        seen?.(data.area);
        const level = data.unitLevel as GroupLevel;
        for (const unit of data.units) {
          if (unit.lead) leads.set(leadKey(level, unitKey(query, level, unit)), unit.lead);
        }
        if (level === 'center') {
          return of(
            data.units
              .filter((u) => u.key.centerId !== null)
              .map((u) => ({
                id: u.key.centerId!,
                place: {
                  worker: u.lead,
                  sector: query.sector ?? data.area.sector ?? '',
                  project: query.project ?? data.area.project ?? '',
                  districtId: query.districtId ?? data.area.district?.id ?? null,
                  district: data.area.district?.name ?? '',
                },
              })),
          );
        }
        const units = data.units.filter((u) => u.centers > 0 || u.children > 0);
        if (!units.length) return of([]);
        return from(units).pipe(
          mergeMap((u) => this.walk(subQuery(query, level, u), leads), AREA_CONCURRENCY),
          toArray(),
          map((lists) => lists.flat()),
        );
      }),
    );
  }
}

const norm = (value: string | null | undefined) => (value ?? '').trim().toLowerCase();

function unitKey(query: AreaQuery, level: GroupLevel, unit: AreaUnit) {
  return {
    districtId: unit.key.districtId ?? query.districtId ?? null,
    project: unit.key.project ?? (level === 'project' ? unit.name : (query.project ?? null)),
    sector: unit.key.sector ?? (level === 'sector' ? unit.name : (query.sector ?? null)),
    centreId: unit.key.centerId,
  };
}

function subQuery(query: AreaQuery, level: GroupLevel, unit: AreaUnit): AreaQuery {
  const key = unitKey(query, level, unit);
  switch (level) {
    case 'district':
      return { level: 'district', stateId: query.stateId, districtId: key.districtId };
    case 'project':
      return {
        level: 'project',
        stateId: query.stateId,
        districtId: key.districtId,
        project: key.project,
      };
    default:
      return {
        level: 'sector',
        stateId: query.stateId,
        districtId: key.districtId,
        project: key.project,
        sector: key.sector,
      };
  }
}

function fallbackInfo(query: AreaQuery): AreaInfo {
  return {
    level: query.level,
    name: query.sector ?? query.project ?? '',
    state: null,
    district: null,
    project: query.project ?? null,
    sector: query.sector ?? null,
  };
}
