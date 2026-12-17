import type { SessionNumber } from '@core/models/assessment';
import type { Competency, Domain } from '@core/models/competency';
import type { ChildResult, DashboardChild } from '@core/models/dashboard';
import type { Level } from '@core/models/level';

import { groupCentres } from './area';
import {
  type CentreSummary,
  childSummary,
  childrenMostHelp,
  competencyResult,
  daysBetween,
  domainsStruggling,
  overallLevel,
  tally,
  topBySchoolReady,
  topByNeedHelp,
} from './rules';

function competency(id: number, domainId: number): Competency {
  return {
    id,
    name: `C${id}`,
    description: '',
    domainId,
    domainName: `D${domainId}`,
    slug: `c${id}`,
  };
}

/** Two domains: 1 (competencies 1–2) and 2 (competency 3). */
const DOMAINS: Domain[] = [
  { id: 1, name: 'D1', slug: 'd1', competencies: [competency(1, 1), competency(2, 1)] },
  { id: 2, name: 'D2', slug: 'd2', competencies: [competency(3, 2)] },
];

const B: Level = 'beginning';
const P: Level = 'progressing';
const A: Level = 'advancing';
const S: Level = 'schoolReady';

function rows(childId: number, competencyId: number, levels: Level[]): ChildResult[] {
  return levels.map((level, i) => ({
    childId,
    competencyId,
    session: (i + 1) as SessionNumber,
    level,
    date: `2026-0${i + 1}-10`,
  }));
}

function child(id: number, gender: 'Boy' | 'Girl' = 'Girl'): DashboardChild {
  return { id, name: `Child ${id}`, gender, dateOfBirth: '2021-01-01', symbol: '' };
}

function result(levels: Level[]) {
  return competencyResult(DOMAINS[0].competencies[0], DOMAINS[0], rows(1, 1, levels));
}

describe('READY rules: one competency', () => {
  it('compares the latest level with the first', () => {
    expect(result([B, P, A, S])).toEqual(
      expect.objectContaining({ first: B, latest: S, change: 'up', help: null }),
    );
    expect(result([P, P]).change).toBe('same');
    expect(result([A, P]).change).toBe('down');
    expect(result([P]).change).toBeNull();
  });

  it('needs help at Beginning, even after one assessment', () => {
    expect(result([B]).help).toBe('beginning');
    expect(result([B, B]).help).toBe('beginning');
  });

  it('needs help after a drop from the assessment before, even above where it started', () => {
    // Patterns: Beginning, Progressing, Advancing, Beginning
    expect(result([B, P, A, B])).toEqual(
      expect.objectContaining({ previous: A, latest: B, change: 'same', help: 'drop' }),
    );
    // Sharing with others: Beginning, Advancing, Advancing, Progressing (improved, yet dropped)
    expect(result([B, A, A, P])).toEqual(expect.objectContaining({ change: 'up', help: 'drop' }));
    expect(result([S, A]).help).toBe('drop');
  });

  it('needs no help while not going down and above Beginning', () => {
    expect(result([P]).help).toBeNull();
    expect(result([P, P]).help).toBeNull();
    expect(result([]).help).toBeNull();
  });

  it('skips results without a level', () => {
    const r = competencyResult(DOMAINS[0].competencies[0], DOMAINS[0], [
      { childId: 1, competencyId: 1, session: 1, level: P, date: null },
      { childId: 1, competencyId: 1, session: 2, level: null, date: null },
    ]);
    expect(r.marks.length).toBe(1);
    expect(r.latest).toBe(P);
  });
});

describe('READY rules: a child', () => {
  it('takes the middle level, and School Ready only when every competency is', () => {
    expect(overallLevel([], 17)).toBe('notStarted');
    expect(overallLevel([B, P, S], 17)).toBe('progressing');
    expect(overallLevel([B, P, A, S], 17)).toBe('progressing');
    expect(overallLevel([S, S, S], 17)).toBe('advancing');
    expect(overallLevel([S, S, S], 3)).toBe('schoolReady');
  });

  it('is School Ready only with every competency assessed at School Ready', () => {
    const all = [...rows(1, 1, [S]), ...rows(1, 2, [P, S]), ...rows(1, 3, [S])];
    expect(childSummary(child(1), 9, DOMAINS, all).schoolReady).toBe(true);
    const missing = [...rows(1, 1, [S]), ...rows(1, 2, [S])];
    const summary = childSummary(child(1), 9, DOMAINS, missing);
    expect(summary.schoolReady).toBe(false);
    expect(summary.fully).toBe(false);
    expect(summary.now).toBe('advancing');
  });

  it('counts what was assessed, improved and needs help', () => {
    const summary = childSummary(child(1), 9, DOMAINS, [
      ...rows(1, 1, [B, P]),
      ...rows(1, 2, [A, P]),
      ...rows(2, 3, [B]), // another child's
    ]);
    expect(summary.assessed).toBe(2);
    expect(summary.total).toBe(3);
    expect(summary.started).toBe(true);
    expect(summary.improved.map((r) => r.competency.id)).toEqual([1]);
    expect(summary.declined.map((r) => r.competency.id)).toEqual([2]);
    expect(summary.help.map((r) => r.competency.id)).toEqual([2]);
    expect(summary.first).toBe('beginning');
    expect(summary.now).toBe('progressing');
    expect(summary.lastDate).toBe('2026-02-10');
  });
});

describe('READY rules: counting children', () => {
  const results = [
    ...rows(1, 1, [B]), // child 1 needs help in D1
    ...rows(1, 3, [B]), // and in D2
    ...rows(2, 1, [B]), // child 2 needs help in D1 (competency 1)
    ...rows(2, 2, [P]),
    ...[1, 2, 3].flatMap((c) => rows(3, c, [S])), // child 3 is School Ready
  ];
  const children = [child(1, 'Boy'), child(2), child(3), child(4)].map((c) =>
    childSummary(c, 9, DOMAINS, results),
  );
  const t = tally(children, DOMAINS);

  it('adds up the children', () => {
    expect(t).toEqual(
      expect.objectContaining({
        children: 4,
        boys: 1,
        girls: 3,
        started: 3,
        fully: 1,
        schoolReady: 1,
        needHelp: 2,
      }),
    );
    expect(t.now).toEqual({
      beginning: 2,
      progressing: 0,
      advancing: 0,
      schoolReady: 1,
      notStarted: 1,
    });
    expect(t.helpByCompetency.get(1)).toBe(2);
    expect(t.helpByDomain.get(1)).toBe(2);
    expect(t.helpByDomain.get(2)).toBe(1);
  });

  it('lists the children and domains needing most help', () => {
    expect(childrenMostHelp(children).map((c) => c.child.id)).toEqual([1, 2]);
    expect(domainsStruggling(t, DOMAINS)).toEqual([
      expect.objectContaining({ children: 2, hardestChildren: 2 }),
      expect.objectContaining({ children: 1 }),
    ]);
  });

  it('groups centres and ranks them', () => {
    const centre = (id: number, sector: string, list: typeof children): CentreSummary => ({
      id,
      name: `AWC ${id}`,
      code: '',
      worker: '',
      sector,
      project: 'P',
      districtId: 1,
      district: 'D',
      state: 'S',
      children: list,
      tally: tally(list, DOMAINS),
    });
    const centres = [
      centre(1, 'North', children.slice(0, 2)),
      centre(2, 'North', children.slice(2)),
      centre(3, 'South', [children[3]]),
    ];
    const sectors = groupCentres(centres, 'sector', DOMAINS, new Map([['s:1|p|north', 'Mina']]));
    expect(sectors.map((s) => [s.name, s.lead, s.tally.children])).toEqual([
      ['North', 'Mina', 4],
      ['South', '', 1],
    ]);
    expect(topBySchoolReady(centres).map((c) => c.id)).toEqual([2]);
    expect(topByNeedHelp(centres).map((c) => c.id)).toEqual([1]);
  });

  it('counts days between dates', () => {
    expect(daysBetween('2026-11-05', '2026-11-16')).toBe(11);
    expect(daysBetween(null, '2026-11-16')).toBeNull();
  });
});
