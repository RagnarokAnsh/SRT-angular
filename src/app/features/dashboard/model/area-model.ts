import { SESSION_NUMBERS, type SessionNumber } from '@core/models/assessment';
import type { Competency, Domain } from '@core/models/competency';
import type {
  AreaDashboardData,
  AreaUnit,
  ChangeCounts,
  CompetencyCounts,
  LevelCounts,
} from '@core/models/dashboard';

import {
  type StandingCounts,
  addChanges,
  addLevels,
  emptyChanges,
  emptyLevels,
  percent,
  perSkillChanges,
  perSkillStandings,
  shareAt,
  toStandings,
  totalOf,
} from './levels';
import { type SessionSelection, changeKey } from './sessions';

// An area (a sector, project, district or state) and its units, worked out from the counts
// GET /dashboard/area sends. Which units need support, and in which competency, is decided
// here, by the rules below. Levels are counted, never averaged: a unit or skill is described
// by how many of its results are at Beginning and at School Ready.

/** How units needing support are picked (also written up in docs/DASHBOARD-API.md). */
export const SUPPORT_RULES = {
  /** A competency is a gap when at least this share of its results are at Beginning… */
  mostlyBeginning: 0.5,
  /**
   * …or when its share at Beginning is at least this much above the whole area's (15
   * percentage points, compared as shown: in whole percents).
   */
  aboveArea: 0.15,
  /** Fewer results than this in a competency are too few to judge. */
  minResults: 5,
  /** A competency went down when more children went down than up, and at least this many. */
  minDeclines: 2,
  /** A unit that assessed fewer than this share of its children in the session… */
  minCoverage: 0.5,
  /**
   * Which units need support: points for a competency that went down, for each low one, and
   * for assessing too few children; from `minScore` points on. With 17 competencies nearly
   * every unit has one low competency (shown as a gap); this picks out the ones that stand out.
   */
  downScore: 3,
  lowScore: 1,
  coverageScore: 3,
  minScore: 3,
} as const;

/** Share (0–1) of the results at a level in the first and the last chosen session. */
export interface Shares {
  from: number | null;
  to: number | null;
}

/** The shares of results at Beginning and at School Ready. */
export interface LevelShares {
  beginning: Shares;
  schoolReady: Shares;
}

export interface SkillStat extends LevelShares {
  competency: Competency;
  domain: Domain;
  levels: { from: LevelCounts | null; to: LevelCounts };
  /** Results in the later session. */
  results: number;
  change: ChangeCounts | null;
}

/**
 * `down`: more children went down than up; `low`: mostly at Beginning, or many more at
 * Beginning than in the area.
 */
export type GapReason = 'down' | 'low';

export interface SkillGap extends SkillStat {
  reason: GapReason;
  /** The whole area's share at Beginning in this competency. */
  areaBeginning: number | null;
}

export interface UnitView extends LevelShares {
  unit: AreaUnit;
  /** In the later session. */
  coverage: { assessed: number; complete: number; percent: number; low: boolean };
  /** Children who went up, stayed or went down, on average per skill. */
  change: ChangeCounts | null;
  /** Share at Beginning per domain, by domain id. */
  domains: ReadonlyMap<number, Shares>;
  /** Per competency, by competency id. */
  skills: ReadonlyMap<number, SkillStat>;
  /** Competencies the unit is behind in, most urgent first. */
  gaps: SkillGap[];
  /** Stands out enough to need support (see SUPPORT_RULES). */
  needsSupport: boolean;
  /** The support score: higher is more urgent. */
  priority: number;
}

export interface DomainStat extends LevelShares {
  domain: Domain;
  /** The children at each level, and how they changed, on average per skill. */
  bars: { from: StandingCounts | null; to: StandingCounts };
  change: ChangeCounts | null;
  skills: SkillStat[];
}

export interface TrendRow {
  session: SessionNumber;
  children: number;
  assessed: number;
  complete: number;
  /** Shares of the session's results at Beginning and at School Ready. */
  beginning: number | null;
  schoolReady: number | null;
  /** The children at each level on average per skill. */
  bars: StandingCounts;
}

export interface AreaTotals extends LevelShares {
  units: number;
  centers: number;
  children: number;
  coverage: { assessed: number; complete: number; percent: number };
  /** The children at each level, and how they changed, on average per skill. */
  change: ChangeCounts | null;
  bars: { from: StandingCounts | null; to: StandingCounts };
}

export interface AreaView {
  chosen: SessionSelection;
  totals: AreaTotals;
  /** The competencies with the most results at Beginning across the whole area. */
  weakest: SkillStat[];
  domains: DomainStat[];
  trends: TrendRow[];
  /** In the order the API sends them (by name). */
  units: UnitView[];
  /** The units that need support, most urgent first. */
  needSupport: UnitView[];
}

/** How many of the area's weakest competencies to name. */
const WEAKEST = 3;

const NO_COUNTS: CompetencyCounts = {
  levels: SESSION_NUMBERS.map(emptyLevels),
  changes: {},
};

/** Sessions in which some unit has a result. */
export function areaSessions(data: AreaDashboardData): SessionNumber[] {
  return SESSION_NUMBERS.filter((n) =>
    data.units.some(
      (unit) =>
        unit.coverage[n - 1].assessed > 0 ||
        [...unit.competencies.values()].some((c) => totalOf(c.levels[n - 1]) > 0),
    ),
  );
}

/** Share of the area's children with at least one result in a session (0–1). */
export function areaAssessedShare(data: AreaDashboardData, session: SessionNumber): number {
  const children = data.units.reduce((sum, unit) => sum + unit.children, 0);
  const assessed = data.units.reduce((sum, unit) => sum + unit.coverage[session - 1].assessed, 0);
  return children > 0 ? assessed / children : 0;
}

function levelsAt(counts: CompetencyCounts, session: SessionNumber | null): LevelCounts | null {
  return session === null ? null : counts.levels[session - 1];
}

/** How children changed from the first chosen session to the last (null with one session). */
function changeAt(counts: CompetencyCounts, chosen: SessionSelection): ChangeCounts | null {
  if (chosen.from === null) return null;
  return counts.changes[changeKey(chosen.from, chosen.to)] ?? emptyChanges();
}

/** The shares at Beginning and at School Ready of two sessions' counts. */
function sharesOf(from: LevelCounts | null, to: LevelCounts): LevelShares {
  return {
    beginning: { from: from && shareAt(from, 'beginning'), to: shareAt(to, 'beginning') },
    schoolReady: { from: from && shareAt(from, 'schoolReady'), to: shareAt(to, 'schoolReady') },
  };
}

function skillStat(
  competency: Competency,
  domain: Domain,
  counts: CompetencyCounts,
  chosen: SessionSelection,
): SkillStat {
  const from = levelsAt(counts, chosen.from);
  const to = levelsAt(counts, chosen.to)!;
  return {
    competency,
    domain,
    ...sharesOf(from, to),
    levels: { from, to },
    results: totalOf(to),
    change: changeAt(counts, chosen),
  };
}

/**
 * Several competencies together (a domain, a unit, the whole area): their results added up, for
 * the shares, and their changes as the average per skill, in whole children.
 */
function combine(stats: readonly SkillStat[], chosen: SessionSelection) {
  const to = stats.reduce((sum, s) => addLevels(sum, s.levels.to), emptyLevels());
  const from =
    chosen.from === null
      ? null
      : stats.reduce((sum, s) => addLevels(sum, s.levels.from ?? emptyLevels()), emptyLevels());
  const change =
    chosen.from === null
      ? null
      : perSkillChanges(
          stats.reduce((sum, s) => addChanges(sum, s.change ?? emptyChanges()), emptyChanges()),
          stats.length,
        );
  return { levels: { from, to }, ...sharesOf(from, to), change };
}

/**
 * Results of several skills added up, as the children at each level on average per skill
 * (those not assessed included), in whole children.
 */
function perSkillBars(sum: LevelCounts, children: number, skills: number): StandingCounts {
  return perSkillStandings(toStandings(sum, children * skills), skills);
}

/** Why a unit needs support in a competency, if it does. */
export function gapReason(stat: SkillStat, areaBeginning: number | null): GapReason | null {
  if (stat.results < SUPPORT_RULES.minResults) return null;
  const change = stat.change;
  if (change && change.down > change.up && change.down >= SUPPORT_RULES.minDeclines) {
    return 'down';
  }
  const beginning = stat.beginning.to;
  if (beginning === null) return null;
  if (beginning >= SUPPORT_RULES.mostlyBeginning) return 'low';
  // In whole percents as shown, so a unit shown 15 points above is a gap.
  if (
    areaBeginning !== null &&
    percent(beginning, 1) - percent(areaBeginning, 1) >= percent(SUPPORT_RULES.aboveArea, 1)
  ) {
    return 'low';
  }
  return null;
}

export function buildAreaView(
  data: AreaDashboardData,
  domains: readonly Domain[],
  chosen: SessionSelection,
): AreaView {
  const refs = domains.flatMap((domain) =>
    domain.competencies.map((competency) => ({ competency, domain })),
  );
  const competencyCount = refs.length;

  // Each unit's competencies, then the whole area's (the sum of its units).
  const unitSkills = data.units.map(
    (unit) =>
      new Map(
        refs.map(({ competency, domain }) => [
          competency.id,
          skillStat(competency, domain, unit.competencies.get(competency.id) ?? NO_COUNTS, chosen),
        ]),
      ),
  );
  const areaCounts = refs.map(({ competency }) => areaCountsOf(data, competency.id));
  const areaSkills = refs.map(({ competency, domain }, i) =>
    skillStat(competency, domain, areaCounts[i], chosen),
  );
  const areaBeginningOf = new Map(areaSkills.map((s) => [s.competency.id, s.beginning.to]));

  const units = data.units.map((unit, i): UnitView => {
    const skills = unitSkills[i];
    const all = combine([...skills.values()], chosen);
    const coverage = unit.coverage[chosen.to - 1];
    const lowCoverage =
      unit.children > 0 && coverage.assessed / unit.children < SUPPORT_RULES.minCoverage;
    const gaps = [...skills.values()]
      .map((stat) => {
        const areaBeginning = areaBeginningOf.get(stat.competency.id) ?? null;
        const reason = gapReason(stat, areaBeginning);
        return reason ? { ...stat, reason, areaBeginning } : null;
      })
      .filter((gap): gap is SkillGap => gap !== null)
      .sort(
        (a, b) =>
          (a.reason === 'down' ? 0 : 1) - (b.reason === 'down' ? 0 : 1) ||
          (b.beginning.to ?? 0) - (a.beginning.to ?? 0),
      );
    const downs = gaps.filter((g) => g.reason === 'down').length;
    const score =
      downs * SUPPORT_RULES.downScore +
      (gaps.length - downs) * SUPPORT_RULES.lowScore +
      (lowCoverage ? SUPPORT_RULES.coverageScore : 0);
    return {
      unit,
      coverage: {
        assessed: coverage.assessed,
        complete: coverage.complete,
        percent: percent(coverage.assessed, unit.children),
        low: lowCoverage,
      },
      beginning: all.beginning,
      schoolReady: all.schoolReady,
      change: all.change,
      domains: new Map(
        domains.map((domain) => [
          domain.id,
          combine(
            domain.competencies.map((c) => skills.get(c.id)!),
            chosen,
          ).beginning,
        ]),
      ),
      skills,
      gaps,
      needsSupport: score >= SUPPORT_RULES.minScore,
      priority: score,
    };
  });

  const children = data.units.reduce((sum, u) => sum + u.children, 0);
  const all = combine(areaSkills, chosen);
  const coverage = data.units.reduce(
    (sum, u) => ({
      assessed: sum.assessed + u.coverage[chosen.to - 1].assessed,
      complete: sum.complete + u.coverage[chosen.to - 1].complete,
    }),
    { assessed: 0, complete: 0 },
  );

  return {
    chosen,
    weakest: areaSkills
      .filter((s) => s.beginning.to !== null && s.results >= SUPPORT_RULES.minResults)
      .sort((a, b) => b.beginning.to! - a.beginning.to!)
      .slice(0, WEAKEST),
    totals: {
      units: data.units.length,
      centers: data.units.reduce((sum, u) => sum + u.centers, 0),
      children,
      coverage: { ...coverage, percent: percent(coverage.assessed, children) },
      beginning: all.beginning,
      schoolReady: all.schoolReady,
      change: all.change,
      bars: {
        from: all.levels.from && perSkillBars(all.levels.from, children, competencyCount),
        to: perSkillBars(all.levels.to, children, competencyCount),
      },
    },
    domains: domains.map((domain) => {
      const skills = areaSkills.filter((s) => s.domain.id === domain.id);
      const sum = combine(skills, chosen);
      return {
        domain,
        beginning: sum.beginning,
        schoolReady: sum.schoolReady,
        bars: {
          from: sum.levels.from && perSkillBars(sum.levels.from, children, skills.length),
          to: perSkillBars(sum.levels.to, children, skills.length),
        },
        change: sum.change,
        skills,
      };
    }),
    trends: areaSessions(data).map((session) => {
      const levels = areaCounts.reduce(
        (sum, counts) => addLevels(sum, counts.levels[session - 1]),
        emptyLevels(),
      );
      return {
        session,
        children,
        assessed: data.units.reduce((sum, u) => sum + u.coverage[session - 1].assessed, 0),
        complete: data.units.reduce((sum, u) => sum + u.coverage[session - 1].complete, 0),
        beginning: shareAt(levels, 'beginning'),
        schoolReady: shareAt(levels, 'schoolReady'),
        bars: perSkillBars(levels, children, competencyCount),
      };
    }),
    units,
    needSupport: units
      .filter((u) => u.needsSupport)
      .sort(
        (a, b) =>
          b.priority - a.priority ||
          (b.beginning.to ?? -1) - (a.beginning.to ?? -1) ||
          a.unit.name.localeCompare(b.unit.name),
      ),
  };
}

/** One competency's counts over the whole area: the sum of its units'. */
function areaCountsOf(data: AreaDashboardData, competencyId: number): CompetencyCounts {
  const of = (unit: AreaUnit) => unit.competencies.get(competencyId) ?? NO_COUNTS;
  return {
    levels: SESSION_NUMBERS.map((n) =>
      data.units.reduce((sum, unit) => addLevels(sum, of(unit).levels[n - 1]), emptyLevels()),
    ),
    changes: data.units.reduce<Record<string, ChangeCounts>>((sum, unit) => {
      for (const [key, change] of Object.entries(of(unit).changes)) {
        sum[key] = addChanges(sum[key] ?? emptyChanges(), change);
      }
      return sum;
    }, {}),
  };
}
