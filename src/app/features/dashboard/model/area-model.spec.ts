import type { Competency, Domain } from '@core/models/competency';
import type {
  AreaDashboardData,
  AreaUnit,
  ChangeCounts,
  CompetencyCounts,
  LevelCounts,
  UnitLevel,
} from '@core/models/dashboard';

import {
  SUPPORT_RULES,
  type SkillStat,
  areaAssessedShare,
  areaSessions,
  buildAreaView,
  gapReason,
} from './area-model';
import { selection } from './sessions';

const competency = (id: number, domainId: number): Competency => ({
  id,
  name: `C${id}`,
  description: '',
  domainId,
  domainName: `D${domainId}`,
  slug: `c${id}`,
});

const domains: Domain[] = [
  { id: 1, name: 'D1', slug: 'd1', competencies: [competency(1, 1), competency(2, 1)] },
  { id: 2, name: 'D2', slug: 'd2', competencies: [competency(3, 2)] },
];

const levels = (b: number, p: number, a: number, s: number): LevelCounts => ({
  beginning: b,
  progressing: p,
  advancing: a,
  schoolReady: s,
});
const none = levels(0, 0, 0, 0);
const change = (up: number, same: number, down: number): ChangeCounts => ({ up, same, down });
const noChange = change(0, 0, 0);

/** S1 and S2 level counts, and the S1→S2 change. */
function counts(
  s1: LevelCounts,
  s2: LevelCounts,
  s1to2: ChangeCounts = noChange,
): CompetencyCounts {
  return { levels: [s1, s2, none, none], changes: { '1-2': s1to2 } };
}

function unit(
  name: string,
  children: number,
  assessed: [number, number],
  competencies: Record<number, CompetencyCounts>,
  centerId: number | null = null,
): AreaUnit {
  return {
    key: { stateId: null, districtId: 1, project: 'P', sector: null, centerId },
    name,
    code: '',
    lead: '',
    centers: 1,
    children,
    coverage: [
      { assessed: assessed[0], complete: assessed[0] },
      { assessed: assessed[1], complete: assessed[1] },
      { assessed: 0, complete: 0 },
      { assessed: 0, complete: 0 },
    ],
    competencies: new Map(Object.entries(competencies).map(([id, c]) => [Number(id), c])),
  };
}

function area(units: AreaUnit[], unitLevel: UnitLevel = 'center'): AreaDashboardData {
  return {
    area: { level: 'sector', name: 'S', state: null, district: null, project: 'P', sector: 'S' },
    unitLevel,
    units,
  };
}

// 10 children each. Good is ahead everywhere. Weak is far behind in C1 and C2 (2 low = 2 points:
// a gap, but not enough on its own). Falling went down in C3 (3 points: needs support).
const good = unit('Good', 10, [10, 10], {
  1: counts(levels(2, 6, 2, 0), levels(0, 2, 6, 2), change(8, 2, 0)),
  2: counts(levels(2, 6, 2, 0), levels(0, 2, 6, 2), change(8, 2, 0)),
  3: counts(levels(2, 6, 2, 0), levels(0, 2, 6, 2), change(8, 2, 0)),
});
const weak = unit('Weak', 10, [10, 10], {
  1: counts(levels(8, 2, 0, 0), levels(6, 4, 0, 0), change(2, 8, 0)),
  2: counts(levels(8, 2, 0, 0), levels(5, 5, 0, 0), change(3, 7, 0)),
  3: counts(levels(2, 6, 2, 0), levels(0, 4, 6, 0), change(6, 4, 0)),
});
const falling = unit('Falling', 10, [10, 10], {
  1: counts(levels(2, 6, 2, 0), levels(0, 4, 6, 0), change(6, 4, 0)),
  2: counts(levels(2, 6, 2, 0), levels(0, 4, 6, 0), change(6, 4, 0)),
  3: counts(levels(0, 2, 6, 2), levels(2, 6, 2, 0), change(0, 4, 6)),
});
const behind = unit('Behind', 10, [10, 3], {
  1: counts(levels(2, 6, 2, 0), levels(0, 2, 1, 0)),
  2: counts(levels(2, 6, 2, 0), levels(0, 2, 1, 0)),
  3: counts(levels(2, 6, 2, 0), levels(0, 2, 1, 0)),
});

const stat = (to: LevelCounts, change: ChangeCounts | null = null): SkillStat => {
  const results = to.beginning + to.progressing + to.advancing + to.schoolReady;
  return {
    competency: competency(1, 1),
    domain: domains[0],
    beginning: { from: null, to: to.beginning / results },
    schoolReady: { from: null, to: to.schoolReady / results },
    levels: { from: null, to },
    results,
    change,
  };
};

describe('gapReason', () => {
  it('flags a competency where more children went down than up', () => {
    expect(gapReason(stat(levels(2, 6, 2, 0), change(1, 3, 4)), 0.2)).toBe('down');
    // One child down is not enough.
    expect(gapReason(stat(levels(2, 6, 2, 0), change(0, 9, 1)), 0.2)).toBeNull();
  });

  it('flags half or more at Beginning', () => {
    expect(SUPPORT_RULES.mostlyBeginning).toBe(0.5);
    expect(gapReason(stat(levels(5, 5, 0, 0)), null)).toBe('low');
    expect(gapReason(stat(levels(4, 6, 0, 0)), null)).toBeNull();
  });

  it('flags 15 points or more at Beginning than the area, in whole percents as shown', () => {
    expect(gapReason(stat(levels(4, 6, 0, 0)), 0.25)).toBe('low');
    expect(gapReason(stat(levels(4, 6, 0, 0)), 0.254)).toBe('low');
    expect(gapReason(stat(levels(4, 6, 0, 0)), 0.26)).toBeNull();
  });

  it('ignores competencies with too few results to judge', () => {
    expect(gapReason(stat(levels(3, 0, 0, 0)), 0)).toBeNull();
  });
});

describe('buildAreaView', () => {
  const data = area([behind, falling, good, weak]);
  const view = buildAreaView(data, domains, selection([1, 2])!);
  const byName = (name: string) => view.units.find((u) => u.unit.name === name)!;

  it('knows which sessions have results and how much of each is done', () => {
    expect(areaSessions(data)).toEqual([1, 2]);
    expect(areaAssessedShare(data, 2)).toBe(33 / 40);
  });

  it('adds up the whole area', () => {
    expect(view.totals).toMatchObject({
      units: 4,
      centers: 4,
      children: 40,
      coverage: { assessed: 33, complete: 33, percent: 83 },
    });
    // On average per skill: session 2's 13, 39, 41 and 6 results at each level, and 21 not
    // assessed (of 40 children × 3 skills), over 3 skills, in whole children.
    expect(view.totals.bars.to).toEqual({
      beginning: 4,
      progressing: 13,
      advancing: 14,
      schoolReady: 2,
      other: 0,
      none: 7,
    });
    // Good 3 × (8, 2, 0), Weak (2, 8, 0) + (3, 7, 0) + (6, 4, 0), Falling (6, 4, 0) × 2 +
    // (0, 4, 6): 47, 37 and 6 over 3 skills.
    expect(view.totals.change).toEqual({ up: 16, same: 12, down: 2 });
  });

  it('finds each unit’s gaps and why', () => {
    expect(byName('Weak').gaps.map((g) => [g.competency.id, g.reason])).toEqual([
      [1, 'low'],
      [2, 'low'],
    ]);
    expect(byName('Falling').gaps.map((g) => [g.competency.id, g.reason])).toEqual([[3, 'down']]);
    expect(byName('Good').gaps).toEqual([]);
  });

  it('picks out the units that need support, most urgent first', () => {
    // Both score 3; Falling has more results at Beginning (2 of 30, Behind none).
    expect(view.needSupport.map((u) => u.unit.name)).toEqual(['Falling', 'Behind']);
    expect(byName('Behind').coverage).toEqual({ assessed: 3, complete: 3, percent: 30, low: true });
    // Two low competencies: a gap, but not support on its own.
    expect(byName('Weak').needsSupport).toBe(false);
  });

  it('gives the share at Beginning per domain, per unit and over the area', () => {
    // Good's D1: 4 of 20 results at Beginning in session 1, none in session 2.
    expect(byName('Good').domains.get(1)).toEqual({ from: 0.2, to: 0 });
    // C3 in session 2: 2 of 33 results at Beginning (Falling's), 2 at School Ready (Good's).
    expect(view.domains[1].beginning.to).toBeCloseTo(2 / 33, 5);
    expect(view.domains[1].schoolReady.to).toBeCloseTo(2 / 33, 5);
  });

  it('names the competencies with the most results at Beginning', () => {
    expect(view.weakest.map((s) => s.competency.id)).toEqual([1, 2, 3]);
  });

  it('follows the trend session by session', () => {
    expect(view.trends.map((t) => [t.session, t.assessed])).toEqual([
      [1, 40],
      [2, 33],
    ]);
    // Session 1 at Beginning: Good 6, Weak 18, Falling 4, Behind 6, of 120 results.
    expect(view.trends[0].beginning).toBeCloseTo(34 / 120, 5);
    expect(view.trends[0].schoolReady).toBeCloseTo(2 / 120, 5);
  });

  it('has no change with one session, and reads any pair of sessions the API sends', () => {
    expect(buildAreaView(data, domains, selection([2])!).totals.change).toBeNull();
    // Nobody has session 3 here, so S1 → S3 has nothing to compare.
    expect(buildAreaView(data, domains, selection([1, 3])!).totals.change).toEqual({
      up: 0,
      same: 0,
      down: 0,
    });
  });
});
