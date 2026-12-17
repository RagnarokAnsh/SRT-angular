import type { SessionNumber } from '@core/models/assessment';
import type { Competency, Domain } from '@core/models/competency';
import type { CenterDashboardData, ChildResult, DashboardChild } from '@core/models/dashboard';
import { LEVELS, type Level } from '@core/models/level';
import { type IsoDate, isoToLocalDate } from '@core/util/dates';

// The READY dashboards' rules, in one place: every number on every dashboard and in every
// Excel report is worked out here, from the recorded results, so the numbers always match.
//
// For each child and competency (up to four assessments, A1–A4):
// - First level: the earliest assessment. Latest level: the most recent one.
// - Improved / Same / Went down: the latest level against the first (two assessments or more).
// - Needs help: the latest level is Beginning (even after one assessment), or the latest level
//   is lower than the assessment before it.
//
// For each child:
// - Assessment started: at least one competency assessed. Fully assessed: every competency.
// - Needs help: at least one competency needs help.
// - School Ready: every competency assessed, and School Ready in every one of them.
// - Level (now, and when first checked): the middle level of the competencies assessed (the
//   lower of the two middle ones for an even number). School Ready only for a School Ready child;
//   otherwise a middle level of School Ready shows as Advancing.

export type HelpReason = 'drop' | 'beginning';
export type Change = 'up' | 'same' | 'down';
/** Where a child stands overall: a level, or not assessed in anything yet. */
export type Standing = Level | 'notStarted';
export const STANDINGS: readonly Standing[] = [...LEVELS, 'notStarted'];

export interface Mark {
  session: SessionNumber;
  level: Level;
  date: IsoDate | null;
}

export interface CompetencyResult {
  competency: Competency;
  domain: Domain;
  /** The assessments with a level, in session order. */
  marks: Mark[];
  first: Level | null;
  /** The assessment before the latest (null with fewer than two). */
  previous: Level | null;
  latest: Level | null;
  /** Latest against first; null with fewer than two assessments. */
  change: Change | null;
  help: HelpReason | null;
  lastDate: IsoDate | null;
}

export interface ChildSummary {
  child: DashboardChild;
  centreId: number;
  /** Every competency, in the framework's order. */
  results: CompetencyResult[];
  total: number;
  assessed: number;
  started: boolean;
  fully: boolean;
  /** Competencies at each latest level. */
  levels: Record<Level, number>;
  improved: CompetencyResult[];
  declined: CompetencyResult[];
  help: CompetencyResult[];
  schoolReady: boolean;
  now: Standing;
  first: Standing;
  lastDate: IsoDate | null;
}

export function levelIndex(level: Level): number {
  return LEVELS.indexOf(level);
}

function compare(from: Level, to: Level): Change {
  const d = levelIndex(to) - levelIndex(from);
  return d > 0 ? 'up' : d < 0 ? 'down' : 'same';
}

export function maxDate(a: IsoDate | null, b: IsoDate | null): IsoDate | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

/** One competency's assessments of one child, read by the rules above. */
export function competencyResult(
  competency: Competency,
  domain: Domain,
  rows: readonly ChildResult[],
): CompetencyResult {
  const bySession = new Map<number, Mark>();
  for (const row of rows) {
    if (row.level)
      bySession.set(row.session, { session: row.session, level: row.level, date: row.date });
  }
  const marks = [...bySession.values()].sort((a, b) => a.session - b.session);
  const first = marks[0]?.level ?? null;
  const latest = marks.at(-1)?.level ?? null;
  const previous = marks.length > 1 ? marks[marks.length - 2].level : null;
  const change = first && latest && marks.length > 1 ? compare(first, latest) : null;
  let help: HelpReason | null = null;
  if (latest && previous && levelIndex(latest) < levelIndex(previous)) help = 'drop';
  else if (latest === 'beginning') help = 'beginning';
  const lastDate = marks.reduce<IsoDate | null>((d, m) => maxDate(d, m.date), null);
  return { competency, domain, marks, first, previous, latest, change, help, lastDate };
}

/**
 * A child's overall level from the levels of the competencies assessed: the middle one, and
 * School Ready only when every one of the `total` competencies is School Ready.
 */
export function overallLevel(levels: readonly Level[], total: number): Standing {
  if (!levels.length) return 'notStarted';
  const sorted = [...levels].sort((a, b) => levelIndex(a) - levelIndex(b));
  const middle = sorted[Math.floor((sorted.length - 1) / 2)];
  const allReady = levels.length >= total && levels.every((l) => l === 'schoolReady');
  return middle === 'schoolReady' && !allReady ? 'advancing' : middle;
}

export function emptyLevelCounts(): Record<Level, number> {
  return { beginning: 0, progressing: 0, advancing: 0, schoolReady: 0 };
}

export function childSummary(
  child: DashboardChild,
  centreId: number,
  domains: readonly Domain[],
  rows: readonly ChildResult[],
): ChildSummary {
  const byCompetency = new Map<number, ChildResult[]>();
  for (const row of rows) {
    if (row.childId !== child.id) continue;
    const list = byCompetency.get(row.competencyId) ?? [];
    list.push(row);
    byCompetency.set(row.competencyId, list);
  }
  const results = domains.flatMap((domain) =>
    domain.competencies.map((c) => competencyResult(c, domain, byCompetency.get(c.id) ?? [])),
  );
  const total = results.length;
  const assessedResults = results.filter((r) => r.latest);
  const assessed = assessedResults.length;
  const levels = emptyLevelCounts();
  for (const r of assessedResults) levels[r.latest!]++;
  const latestLevels = assessedResults.map((r) => r.latest!);
  const firstLevels = assessedResults.map((r) => r.first!);
  const schoolReady = total > 0 && assessed === total && levels.schoolReady === total;
  return {
    child,
    centreId,
    results,
    total,
    assessed,
    started: assessed > 0,
    fully: total > 0 && assessed === total,
    levels,
    improved: results.filter((r) => r.change === 'up'),
    declined: results.filter((r) => r.change === 'down'),
    help: results.filter((r) => r.help),
    schoolReady,
    now: overallLevel(latestLevels, total),
    first: overallLevel(firstLevels, total),
    lastDate: results.reduce<IsoDate | null>((d, r) => maxDate(d, r.lastDate), null),
  };
}

// A centre

export interface CentreSummary {
  id: number;
  name: string;
  code: string;
  worker: string;
  sector: string;
  project: string;
  districtId: number | null;
  district: string;
  state: string;
  children: ChildSummary[];
  tally: Tally;
}

export interface CentrePlace {
  worker?: string;
  sector?: string;
  project?: string;
  districtId?: number | null;
  district?: string;
}

export function centreSummary(
  data: CenterDashboardData,
  domains: readonly Domain[],
  place: CentrePlace = {},
): CentreSummary {
  const children = data.children.map((child) =>
    childSummary(child, data.center.id, domains, data.results),
  );
  return {
    id: data.center.id,
    name: data.center.name,
    code: data.center.code,
    worker: data.center.workers.join(', ') || place.worker || '',
    sector: place.sector || data.center.sector,
    project: place.project || data.center.project,
    districtId: place.districtId ?? null,
    district: place.district || data.center.district,
    state: data.center.state,
    children,
    tally: tally(children, domains),
  };
}

// Counting children (a centre, a sector, …, a state)

export interface Tally {
  children: number;
  boys: number;
  girls: number;
  started: number;
  fully: number;
  schoolReady: number;
  needHelp: number;
  /** Children at each overall level now, and when first checked. */
  now: Record<Standing, number>;
  first: Record<Standing, number>;
  /** Children needing help, by competency id. */
  helpByCompetency: Map<number, number>;
  /** Children needing help in at least one competency of the domain, by domain id. */
  helpByDomain: Map<number, number>;
  lastDate: IsoDate | null;
}

export function emptyStandings(): Record<Standing, number> {
  return { beginning: 0, progressing: 0, advancing: 0, schoolReady: 0, notStarted: 0 };
}

export function tally(children: readonly ChildSummary[], domains: readonly Domain[]): Tally {
  const t: Tally = {
    children: children.length,
    boys: 0,
    girls: 0,
    started: 0,
    fully: 0,
    schoolReady: 0,
    needHelp: 0,
    now: emptyStandings(),
    first: emptyStandings(),
    helpByCompetency: new Map(domains.flatMap((d) => d.competencies.map((c) => [c.id, 0]))),
    helpByDomain: new Map(domains.map((d) => [d.id, 0])),
    lastDate: null,
  };
  for (const c of children) {
    if (c.child.gender === 'Boy') t.boys++;
    if (c.child.gender === 'Girl') t.girls++;
    if (c.started) t.started++;
    if (c.fully) t.fully++;
    if (c.schoolReady) t.schoolReady++;
    if (c.help.length) t.needHelp++;
    t.now[c.now]++;
    t.first[c.first]++;
    const helpDomains = new Set<number>();
    for (const r of c.help) {
      t.helpByCompetency.set(r.competency.id, (t.helpByCompetency.get(r.competency.id) ?? 0) + 1);
      helpDomains.add(r.domain.id);
    }
    for (const id of helpDomains) t.helpByDomain.set(id, (t.helpByDomain.get(id) ?? 0) + 1);
    t.lastDate = maxDate(t.lastDate, c.lastDate);
  }
  return t;
}

/** Share as a whole percentage (0 when there is nothing to divide). */
export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

export function schoolReadyShare(t: Tally): number {
  return percent(t.schoolReady, t.children);
}

export function needHelpShare(t: Tally): number {
  return percent(t.needHelp, t.children);
}

/** Competencies in which at least one child needs help. */
export function competenciesNeedingHelp(t: Tally): number {
  return [...t.helpByCompetency.values()].filter((n) => n > 0).length;
}

/** Whole days from `from` to `to` (null without a date). */
export function daysBetween(from: IsoDate | null, to: IsoDate): number | null {
  const a = from ? isoToLocalDate(from) : null;
  const b = isoToLocalDate(to);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export const STALE_DAYS = 30;

// Highlights

export const TOP = 5;

const byName = (a: string, b: string) => a.localeCompare(b);

/** Children needing help in the most competencies first. */
export function childrenMostHelp(children: readonly ChildSummary[], limit = TOP): ChildSummary[] {
  return children
    .filter((c) => c.help.length)
    .sort((a, b) => b.help.length - a.help.length || byName(a.child.name, b.child.name))
    .slice(0, limit);
}

export interface DomainStruggle {
  domain: Domain;
  children: number;
  hardest: Competency | null;
  hardestChildren: number;
}

/** Domains by the children needing help in at least one of its competencies, with the hardest. */
export function domainsStruggling(
  t: Tally,
  domains: readonly Domain[],
  limit = TOP,
): DomainStruggle[] {
  return domains
    .map((domain) => {
      let hardest: Competency | null = null;
      let hardestChildren = 0;
      for (const c of domain.competencies) {
        const n = t.helpByCompetency.get(c.id) ?? 0;
        if (n > hardestChildren) {
          hardest = c;
          hardestChildren = n;
        }
      }
      return { domain, children: t.helpByDomain.get(domain.id) ?? 0, hardest, hardestChildren };
    })
    .filter((d) => d.children > 0)
    .sort((a, b) => b.children - a.children || b.hardestChildren - a.hardestChildren)
    .slice(0, limit);
}

/** Anything with a name and a tally: a centre, a sector, a project, a district. */
export interface Tallied {
  name: string;
  tally: Tally;
}

/** Highest share of School Ready children first (only those with any). */
export function topBySchoolReady<T extends Tallied>(units: readonly T[], limit = TOP): T[] {
  return units
    .filter((u) => u.tally.schoolReady > 0)
    .sort(
      (a, b) =>
        schoolReadyShare(b.tally) - schoolReadyShare(a.tally) ||
        b.tally.schoolReady - a.tally.schoolReady ||
        byName(a.name, b.name),
    )
    .slice(0, limit);
}

/** Highest share of children needing help first (only those with any). */
export function topByNeedHelp<T extends Tallied>(units: readonly T[], limit = TOP): T[] {
  return units
    .filter((u) => u.tally.needHelp > 0)
    .sort(
      (a, b) =>
        needHelpShare(b.tally) - needHelpShare(a.tally) ||
        b.tally.needHelp - a.tally.needHelp ||
        byName(a.name, b.name),
    )
    .slice(0, limit);
}
