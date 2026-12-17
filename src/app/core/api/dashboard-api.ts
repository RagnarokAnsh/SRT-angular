import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  type Observable,
  catchError,
  forkJoin,
  from,
  map,
  mergeMap,
  of,
  switchMap,
  throwError,
  toArray,
} from 'rxjs';

import { matchProgress } from '../assessment/progress';
import {
  SESSION_NUMBERS,
  type ChildAssessmentRecord,
  type SessionNumber,
} from '../models/assessment';
import type { ApiCenter } from '../models/center';
import { type Child, toChildGender } from '../models/child';
import {
  AREA_LEVELS,
  type AreaDashboardData,
  type AreaInfo,
  type AreaLevel,
  type AreaQuery,
  type AreaUnit,
  type CenterDashboardData,
  type ChangeCounts,
  type ChildResult,
  type CompetencyCounts,
  type DashboardChild,
  type LevelCounts,
  type SessionCoverage,
  UNIT_LEVEL,
  type UnitKey,
  type UnitLevel,
} from '../models/dashboard';
import { LEVELS, type Level, parseLevel } from '../models/level';
import { type IsoDate, normalizeIsoDate } from '../util/dates';
import { API_BASE_URL } from './api-base-url';
import { AssessmentApi } from './assessment-api';
import { CenterApi } from './center-api';
import { ChildApi } from './child-api';
import { CompetencyApi } from './competency-api';
import { UnexpectedResponseError, text, toId, toNumberOrNull, unwrapItem } from './parse';

type Raw = Record<string, unknown>;

function record(value: unknown): Raw {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** A count: a whole number of zero or more (anything else counts as 0). */
function count(value: unknown): number {
  const n = toNumberOrNull(value);
  return n !== null && Number.isInteger(n) && n > 0 ? n : 0;
}

/** 1–4 as the API sends levels; the stored text ("School Ready") is read too. */
export function toApiLevel(value: unknown): Level | null {
  const n = toNumberOrNull(value);
  if (n !== null) return Number.isInteger(n) && n >= 1 && n <= 4 ? LEVELS[n - 1] : null;
  return parseLevel(value);
}

function toSession(value: unknown): SessionNumber | null {
  const n = toNumberOrNull(value);
  return SESSION_NUMBERS.find((s) => s === n) ?? null;
}

function toDate(value: unknown): IsoDate | null {
  return normalizeIsoDate(value);
}

function named(value: unknown): { id: number; name: string } | null {
  const raw = record(value);
  const id = toId(raw['id']);
  return id === null ? null : { id, name: text(raw['name']) };
}

function emptyLevels(): LevelCounts {
  return { beginning: 0, progressing: 0, advancing: 0, schoolReady: 0 };
}

function toLevelCounts(value: unknown): LevelCounts {
  const values = list(value);
  const counts = emptyLevels();
  LEVELS.forEach((level, i) => (counts[level] = count(values[i])));
  return counts;
}

function toChangeCounts(value: unknown): ChangeCounts {
  const values = list(value);
  return { up: count(values[0]), same: count(values[1]), down: count(values[2]) };
}

/** Exactly `length` entries: missing ones are filled in, extra ones dropped. */
function padded<T>(values: T[], length: number, fill: () => T): T[] {
  return Array.from({ length }, (_, i) => values[i] ?? fill());
}

// GET /dashboard/center/{id}

export function toCenterDashboard(body: unknown): CenterDashboardData {
  const raw = unwrapItem<Raw>(body);
  const center = record(raw['center']);
  const id = toId(center['id']);
  if (id === null) throw new UnexpectedResponseError();

  const children: DashboardChild[] = [];
  for (const item of list(raw['children'])) {
    const child = record(item);
    const childId = toId(child['id']);
    if (childId === null) continue;
    children.push({
      id: childId,
      name: text(child['name']),
      gender: toChildGender(text(child['gender'])),
      dateOfBirth: normalizeIsoDate(child['date_of_birth']),
      symbol: text(child['symbol']),
    });
  }

  const results: ChildResult[] = [];
  for (const item of list(raw['results'])) {
    const row = record(item);
    const childId = toId(row['child_id']);
    const competencyId = toId(row['competency_id']);
    const session = toSession(row['session']);
    if (childId === null || competencyId === null || session === null) continue;
    results.push({
      childId,
      competencyId,
      session,
      level: toApiLevel(row['level']),
      date: toDate(row['date']),
    });
  }

  return {
    center: {
      id,
      name: text(center['name']),
      code: text(center['code']),
      project: text(center['project']),
      sector: text(center['sector']),
      district: named(center['district'])?.name ?? '',
      state: named(center['state'])?.name ?? '',
      workers: list(center['workers'])
        .map((worker) => text(record(worker)['name']))
        .filter(Boolean),
    },
    children,
    results,
  };
}

// GET /dashboard/area

function toAreaLevel(value: unknown): AreaLevel | null {
  const level = text(value).toLowerCase();
  return (AREA_LEVELS as readonly string[]).includes(level) ? (level as AreaLevel) : null;
}

function toUnitLevel(value: unknown, fallback: UnitLevel): UnitLevel {
  const level = text(value).toLowerCase();
  return (
    (['district', 'project', 'sector', 'center'] as const).find((l) => l === level) ?? fallback
  );
}

export function toUnitKey(value: unknown): UnitKey {
  const raw = record(value);
  return {
    stateId: toId(raw['state_id']),
    districtId: toId(raw['district_id']),
    project: text(raw['project']) || null,
    sector: text(raw['sector']) || null,
    centerId: toId(raw['anganwadi_id']),
  };
}

/**
 * Changes keyed by the two sessions compared ("1-3"). An array is read as neighbouring sessions
 * (S1→S2, S2→S3, S3→S4).
 */
function toChanges(value: unknown): Record<string, ChangeCounts> {
  const changes: Record<string, ChangeCounts> = {};
  if (Array.isArray(value)) {
    value.forEach((item, i) => (changes[`${i + 1}-${i + 2}`] = toChangeCounts(item)));
    return changes;
  }
  for (const [key, item] of Object.entries(record(value))) {
    const m = /^([1-4])-([1-4])$/.exec(key);
    if (m && m[1] < m[2]) changes[key] = toChangeCounts(item);
  }
  return changes;
}

function toAreaUnit(value: unknown): AreaUnit {
  const raw = record(value);
  const coverageBySession = new Map<number, SessionCoverage>();
  for (const item of list(raw['coverage'])) {
    const row = record(item);
    const session = toSession(row['session']);
    if (session) {
      coverageBySession.set(session, {
        assessed: count(row['assessed']),
        complete: count(row['complete']),
      });
    }
  }
  const competencies = new Map<number, CompetencyCounts>();
  for (const item of list(raw['competencies'])) {
    const row = record(item);
    const id = toId(row['competency_id']);
    if (id === null) continue;
    competencies.set(id, {
      levels: padded(list(row['levels']).map(toLevelCounts), SESSION_NUMBERS.length, emptyLevels),
      changes: toChanges(row['changes']),
    });
  }
  return {
    key: toUnitKey(raw['key']),
    name: text(raw['name']),
    code: text(raw['code']),
    lead: text(raw['lead']),
    centers: count(raw['centers']),
    children: count(raw['children']),
    coverage: SESSION_NUMBERS.map((n) => coverageBySession.get(n) ?? { assessed: 0, complete: 0 }),
    competencies,
  };
}

export function toAreaDashboard(body: unknown, requested: AreaLevel): AreaDashboardData {
  const raw = unwrapItem<Raw>(body);
  const area = record(raw['area']);
  const level = toAreaLevel(area['level']) ?? requested;
  const info: AreaInfo = {
    level,
    name: text(area['name']),
    state: named(area['state']),
    district: named(area['district']),
    project: text(area['project']) || null,
    sector: text(area['sector']) || null,
  };
  return {
    area: info,
    unitLevel: toUnitLevel(raw['unit_level'], UNIT_LEVEL[level]),
    units: list(raw['units']).map(toAreaUnit),
  };
}

/** Query parameters for an area: its level and the keys down to it. */
export function areaParams(query: AreaQuery): Record<string, string> {
  const params: Record<string, string> = { level: query.level };
  const depth = AREA_LEVELS.indexOf(query.level);
  if (query.stateId != null) params['state_id'] = String(query.stateId);
  if (depth >= 1 && query.districtId != null) params['district_id'] = String(query.districtId);
  if (depth >= 2 && query.project) params['project'] = query.project;
  if (depth >= 3 && query.sector) params['sector'] = query.sector;
  return params;
}

// Until the server has GET /dashboard/center/{id}: the same data from the older endpoints
// (the children, and one assessment table per competency).

export function legacyCenterDashboard(
  centerId: number,
  center: ApiCenter | null,
  children: Child[],
  tables: { competencyId: number; records: ChildAssessmentRecord[] }[],
): CenterDashboardData {
  const results: ChildResult[] = [];
  for (const { competencyId, records } of tables) {
    for (const progress of matchProgress(children, records)) {
      for (const session of progress.sessions) {
        results.push({
          childId: progress.child.id,
          competencyId,
          session: session.session,
          level: session.level,
          date: session.date,
        });
      }
    }
  }
  return {
    center: {
      id: centerId,
      name: center?.name ?? children.find((c) => c.centerName)?.centerName ?? '',
      code: center?.code ?? '',
      project: center?.project ?? '',
      sector: center?.sector ?? '',
      district: '',
      state: '',
      workers: [],
    },
    children: children.map((child) => ({
      id: child.id,
      name: child.name,
      gender: toChildGender(child.gender),
      dateOfBirth: child.dateOfBirth,
      symbol: child.symbol,
    })),
    results,
  };
}

/** Requests in flight at once when the centre falls back to one request per competency. */
const LEGACY_CONCURRENCY = 4;

function isMissingEndpoint(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 404;
}

/** The role dashboards: one request per screen (see docs/DASHBOARD-API.md). */
@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly competencyApi = inject(CompetencyApi);
  private readonly childApi = inject(ChildApi);
  private readonly centerApi = inject(CenterApi);
  private readonly assessmentApi = inject(AssessmentApi);

  /**
   * GET /dashboard/center/{id}. On a server without it (404, e.g. before the backend is
   * deployed), the same data is put together from the older endpoints, so the worker's
   * dashboard keeps working.
   */
  center(centerId: number): Observable<CenterDashboardData> {
    return this.http.get<unknown>(`${this.base}/dashboard/center/${centerId}`).pipe(
      map(toCenterDashboard),
      catchError((error: unknown) =>
        isMissingEndpoint(error) ? this.legacyCenter(centerId) : throwError(() => error),
      ),
    );
  }

  /** GET /dashboard/area: the area's units with their counts. */
  area(query: AreaQuery): Observable<AreaDashboardData> {
    return this.http
      .get<unknown>(`${this.base}/dashboard/area`, { params: areaParams(query) })
      .pipe(map((body) => toAreaDashboard(body, query.level)));
  }

  private legacyCenter(centerId: number): Observable<CenterDashboardData> {
    return forkJoin({
      domains: this.competencyApi.domains(),
      children: this.childApi.listForCenter(centerId),
      center: this.centerApi.get(centerId).pipe(catchError(() => of(null))),
    }).pipe(
      switchMap(({ domains, children, center }) =>
        from(domains.flatMap((d) => d.competencies)).pipe(
          mergeMap(
            (competency) =>
              this.assessmentApi
                .forCompetency(centerId, competency.id)
                .pipe(map((records) => ({ competencyId: competency.id, records }))),
            LEGACY_CONCURRENCY,
          ),
          toArray(),
          map((tables) => legacyCenterDashboard(centerId, center, children, tables)),
        ),
      ),
    );
  }
}
