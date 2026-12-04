import type { SessionNumber } from '@core/models/assessment';
import type { Competency, Domain } from '@core/models/competency';
import type {
  CenterDashboardData,
  ChangeCounts,
  ChildResult,
  DashboardChild,
} from '@core/models/dashboard';
import { LEVELS, type Level } from '@core/models/level';

import {
  CenterIndex,
  FOCUS,
  assessedShare,
  centerView,
  childLevels,
  childReport,
  supportReason,
} from './center-model';
import {
  STANDINGS,
  addChanges,
  emptyChanges,
  emptyStandings,
  perSkill,
  perSkillProgress,
  perSkillStandings,
} from './levels';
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

const child = (
  id: number,
  name: string,
  gender: DashboardChild['gender'] = 'Girl',
): DashboardChild => ({
  id,
  name,
  gender,
  dateOfBirth: '2021-01-01',
});

/**
 * Levels per competency and session, by their place in LEVELS (1 Beginning … 4 School Ready,
 * test shorthand only): `{ 1: [2, 3] }` is C1: S1 Progressing, S2 Advancing.
 */
function results(childId: number, levels: Record<number, (number | null)[]>): ChildResult[] {
  return Object.entries(levels).flatMap(([competencyId, sessions]) =>
    sessions.flatMap((level, i) =>
      level === undefined
        ? []
        : [
            {
              childId,
              competencyId: Number(competencyId),
              session: (i + 1) as SessionNumber,
              level: level === null ? null : (LEVELS[level - 1] as Level),
              date: '2026-07-01',
            },
          ],
    ),
  );
}

function data(children: DashboardChild[], rows: ChildResult[]): CenterDashboardData {
  return {
    center: {
      id: 1,
      name: 'Centre',
      code: 'C-1',
      project: 'P',
      sector: 'S',
      district: 'D',
      state: 'St',
      workers: [],
    },
    children,
    results: rows,
  };
}

const chosen = selection([1, 2])!;

describe('supportReason', () => {
  it('flags a level that went down, or Beginning; nothing else', () => {
    expect(supportReason('advancing', 'progressing')).toBe('down');
    expect(supportReason('beginning', 'beginning')).toBe('beginning');
    expect(supportReason(null, 'beginning')).toBe('beginning');
    expect(supportReason('progressing', 'progressing')).toBeNull();
    expect(supportReason('beginning', 'progressing')).toBeNull();
    expect(supportReason('advancing', null)).toBeNull();
  });
});

describe('centre dashboard', () => {
  // Asha: down in C1, Beginning in C2 (score 3: needs focused help).
  // Ravi: Beginning in C3 only (score 1: listed for that skill only).
  // Meena: better everywhere, not assessed in C3 in session 2.
  // Nobody: never assessed.
  const index = new CenterIndex(
    data(
      [child(1, 'Asha'), child(2, 'Ravi', 'Boy'), child(3, 'Meena'), child(4, 'Nobody', 'Boy')],
      [
        ...results(1, { 1: [3, 2], 2: [1, 1], 3: [2, 3] }),
        ...results(2, { 1: [2, 2], 2: [2, 3], 3: [1, 1] }),
        ...results(3, { 1: [1, 2], 2: [2, 3], 3: [2] }),
        // Unknown competency and unknown child: ignored.
        ...results(1, { 99: [4] }),
        ...results(42, { 1: [4] }),
      ],
    ),
    domains,
  );
  const view = centerView(index, chosen);

  it('knows which sessions have results and how much of each is done', () => {
    expect(index.sessions).toEqual([1, 2]);
    expect(assessedShare(index, 1)).toBe(0.75);
    expect(assessedShare(index, 3)).toBe(0);
  });

  it("counts a child's skills at each level in a session, never giving levels numbers", () => {
    expect(childLevels(index, 1, 1)).toEqual({
      beginning: 1,
      progressing: 1,
      advancing: 1,
      schoolReady: 0,
    });
    // Meena wasn't assessed in C3 in session 2: not counted.
    expect(childLevels(index, 3, 2)).toEqual({
      beginning: 0,
      progressing: 1,
      advancing: 1,
      schoolReady: 0,
    });
    expect(childLevels(index, 4, 1)).toEqual({
      beginning: 0,
      progressing: 0,
      advancing: 0,
      schoolReady: 0,
    });
  });

  it('counts children, assessment status, who improved and who needs focused help', () => {
    expect(view.glance).toEqual({
      children: 4,
      girls: 2,
      boys: 2,
      session: 2,
      complete: 2,
      partial: 1,
      notStarted: 1,
      // On average per skill: C1 1/1/1, C2 2/1/0 and C3 1/1/0 (Meena's C3 is missing in
      // session 2) make 4/3/1, and 4 not compared, over 3 skills. In whole children that add
      // up to the 4 children, the child left over going to the first of the equal remainders.
      progress: { up: 2, same: 1, down: 0, none: 1 },
      needHelp: 1,
    });
  });

  it('lists only children who need focused help, with the competencies to work on', () => {
    expect(FOCUS.minScore).toBe(3);
    expect(view.support.map((s) => s.child.name)).toEqual(['Asha']);
    expect(view.support[0].items.map((i) => [i.competency.id, i.reason])).toEqual([
      [1, 'down'],
      [2, 'beginning'],
    ]);
  });

  it('still lists everyone per skill, most children first', () => {
    expect(view.skills.map((s) => [s.competency.id, s.children.map((c) => c.child.name)])).toEqual([
      [1, ['Asha']],
      [2, ['Asha']],
      [3, ['Ravi']],
    ]);
  });

  it('counts the children at each level on average per skill, one card per session', () => {
    const [s1, s2] = view.levels;
    // Session 1, over the 3 skills: Beginning 3, Progressing 5, Advancing 1, not assessed 3.
    expect(s1).toEqual({
      session: 1,
      counts: { beginning: 1, progressing: 2, advancing: 0, schoolReady: 0, other: 0, none: 1 },
      total: 4,
    });
    // Session 2: 2, 3, 3 and 4 not assessed (Meena's C3, and Nobody).
    expect(s2.counts).toEqual({
      beginning: 1,
      progressing: 1,
      advancing: 1,
      schoolReady: 0,
      other: 0,
      none: 1,
    });
  });

  it('counts the children at each level per skill', () => {
    const [d1, d2] = view.domains;
    expect(d1.skills[0].bars.map((bar) => bar.session)).toEqual([1, 2]);
    expect(d1.skills[0].bars[0]).toEqual({
      session: 1,
      counts: { beginning: 1, progressing: 1, advancing: 1, schoolReady: 0, other: 0, none: 1 },
      total: 4,
    });
    // Meena wasn't assessed in C3 in session 2; Nobody never is.
    expect(d2.skills[0].bars[1].counts).toMatchObject({ beginning: 1, advancing: 1, none: 2 });
  });

  it("shows a domain, and the centre, as the average of their skills' counts", () => {
    const sum = (changes: (ChangeCounts | null)[]) =>
      changes.reduce<ChangeCounts>(
        (total, change) => addChanges(total, change ?? emptyChanges()),
        emptyChanges(),
      );
    const skills = view.domains.flatMap((domain) => domain.skills);
    for (const domain of view.domains) {
      const n = domain.skills.length;
      expect(domain.change).toEqual(
        perSkillProgress(sum(domain.skills.map((s) => s.change)), 4, n),
      );
      expect(domain.needHelp).toBe(
        perSkill(
          domain.skills.reduce((total, s) => total + s.needHelp, 0),
          n,
        ),
      );
    }
    expect(view.glance.progress).toEqual(
      perSkillProgress(sum(skills.map((s) => s.change)), 4, skills.length),
    );
    view.levels.forEach((row, i) => {
      const total = emptyStandings();
      for (const standing of STANDINGS) {
        total[standing] = skills.reduce((n, s) => n + s.bars[i].counts[standing], 0);
      }
      expect(row.counts).toEqual(perSkillStandings(total, skills.length));
    });
  });

  it('keeps every card adding up to the children', () => {
    const add = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b);
    for (const row of view.levels) expect(add(row.counts)).toBe(4);
    expect(add(view.glance.progress!)).toBe(4);
    for (const domain of view.domains) expect(add(domain.change!)).toBe(4);
  });

  it('counts per skill the children who got better and who need help', () => {
    const [d1, d2] = view.domains;
    expect(d1.skills.map((skill) => skill.change)).toEqual([
      { up: 1, same: 1, down: 1 },
      { up: 2, same: 1, down: 0 },
    ]);
    // D1 on average over its 2 skills: 3/2, 2/2 and 1/2 children, and 2/2 not compared. In
    // whole children that still make 4, the half going to the first: better.
    expect(d1.change).toEqual({ up: 2, same: 1, down: 0, none: 1 });
    expect(d2.change).toEqual({ up: 1, same: 1, down: 0, none: 2 });
    // Asha needs help in both of D1's skills (1 child in each); Ravi in D2's.
    expect(d1.skills.map((skill) => skill.needHelp)).toEqual([1, 1]);
    expect([d1.needHelp, d2.needHelp]).toEqual([1, 1]);
  });

  it('counts results that are not a level as other', () => {
    const odd = centerView(
      new CenterIndex(data([child(1, 'Asha')], results(1, { 3: [null] })), domains),
      selection([1])!,
    );
    expect(odd.domains[1].skills[0].bars[0].counts).toMatchObject({ other: 1, none: 0 });
    expect(odd.domains[0].skills[0].bars[0].counts).toMatchObject({ other: 0, none: 1 });
  });

  it('gives each child their status, skills per level and how many went up or down', () => {
    const meena = view.children.find((c) => c.child.name === 'Meena')!;
    expect(meena).toMatchObject({
      assessed: 2,
      total: 3,
      status: 'partial',
      levels: { beginning: 0, progressing: 1, advancing: 1, schoolReady: 0 },
      changes: { up: 2, same: 0, down: 0 },
      change: 'up',
      focus: false,
    });
    // One skill up and one down: neither more up nor more down.
    const asha = view.children.find((c) => c.child.name === 'Asha')!;
    expect(asha).toMatchObject({
      status: 'complete',
      changes: { up: 1, same: 1, down: 1 },
      change: 'same',
      needHelp: 2,
      focus: true,
    });
    const nobody = view.children.find((c) => c.child.name === 'Nobody')!;
    expect(nobody).toMatchObject({ status: 'none', changes: null, change: null });
  });

  it("builds a child's report with every session and what is still to assess", () => {
    const report = childReport(index, chosen, 3)!;
    expect(report.pending.map((p) => p.competency.id)).toEqual([3]);
    const c1 = report.domains[0].items[0];
    expect(c1.sessions.map((s) => s?.level ?? null)).toEqual([
      'beginning',
      'progressing',
      null,
      null,
    ]);
    expect(c1.change).toBe('up');
    expect(report.levels).toEqual([
      { beginning: 1, progressing: 2, advancing: 0, schoolReady: 0 },
      { beginning: 0, progressing: 1, advancing: 1, schoolReady: 0 },
      null,
      null,
    ]);
    expect(report.changes).toEqual({ up: 2, same: 0, down: 0 });
    expect(report.help).toEqual([]);
    expect(childReport(index, chosen, 1)!.help.map((h) => [h.competency.id, h.reason])).toEqual([
      [1, 'down'],
      [2, 'beginning'],
    ]);
    expect(childReport(index, chosen, 999)).toBeNull();
  });

  it('works with a single session: no comparison, Beginning only', () => {
    const single = centerView(index, selection([1])!);
    expect(single.glance.progress).toBeNull();
    expect(single.levels).toHaveLength(1);
    expect(single.domains[0].skills[0].bars).toHaveLength(1);
    expect(single.domains[0].change).toBeNull();
    expect(single.children.every((row) => row.changes === null && row.change === null)).toBe(true);
    expect(single.skills.find((s) => s.competency.id === 2)?.children.map((c) => c.reason)).toEqual(
      ['beginning'],
    );
  });
});
