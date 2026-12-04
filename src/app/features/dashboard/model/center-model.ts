import { SESSION_NUMBERS, type SessionNumber } from '@core/models/assessment';
import type { Competency, Domain } from '@core/models/competency';
import type {
  CenterDashboardData,
  ChangeCounts,
  ChildResult,
  DashboardChild,
  LevelCounts,
} from '@core/models/dashboard';
import type { Level } from '@core/models/level';

import {
  type Change,
  type Progress,
  STANDINGS,
  type StandingCounts,
  addChanges,
  compareLevels,
  emptyChanges,
  emptyLevels,
  emptyStandings,
  overallChange,
  perSkill,
  perSkillProgress,
  perSkillStandings,
} from './levels';
import type { SessionSelection } from './sessions';

// The Anganwadi centre's dashboard: every child, every competency, every session. All of it
// is worked out here from one answer of GET /dashboard/center/{id}. Every number is a count of
// children: in one skill, or, for a domain or the whole centre, the average per skill (its
// skills' counts added up, divided by the number of skills, in whole children). Levels are
// never turned into numbers or averaged.

export interface CompetencyRef {
  competency: Competency;
  domain: Domain;
}

function resultKey(childId: number, competencyId: number, session: number): string {
  return `${childId}:${competencyId}:${session}`;
}

/** The centre's results, looked up by child, competency and session. */
export class CenterIndex {
  /** Every competency of the framework, in order. */
  readonly competencies: CompetencyRef[];
  /** Sorted by name. */
  readonly children: DashboardChild[];
  /** Sessions in which someone has a result. */
  readonly sessions: SessionNumber[];
  private readonly results = new Map<string, ChildResult>();

  constructor(
    readonly data: CenterDashboardData,
    readonly domains: readonly Domain[],
  ) {
    this.competencies = domains.flatMap((domain) =>
      domain.competencies.map((competency) => ({ competency, domain })),
    );
    const known = new Set(this.competencies.map((c) => c.competency.id));
    const childIds = new Set(data.children.map((c) => c.id));
    const found = new Set<SessionNumber>();
    for (const result of data.results) {
      if (!known.has(result.competencyId) || !childIds.has(result.childId)) continue;
      this.results.set(resultKey(result.childId, result.competencyId, result.session), result);
      found.add(result.session);
    }
    this.sessions = SESSION_NUMBERS.filter((n) => found.has(n));
    this.children = [...data.children].sort((a, b) => a.name.localeCompare(b.name));
  }

  result(childId: number, competencyId: number, session: SessionNumber | null): ChildResult | null {
    if (session === null) return null;
    return this.results.get(resultKey(childId, competencyId, session)) ?? null;
  }

  level(childId: number, competencyId: number, session: SessionNumber | null): Level | null {
    return this.result(childId, competencyId, session)?.level ?? null;
  }
}

/** How many of a child's skills are at each level in a session (not assessed: not counted). */
export function childLevels(
  index: CenterIndex,
  childId: number,
  session: SessionNumber,
): LevelCounts {
  const counts = emptyLevels();
  for (const ref of index.competencies) {
    const level = index.level(childId, ref.competency.id, session);
    if (level) counts[level]++;
  }
  return counts;
}

/**
 * How many of a child's skills went up, stayed or went down between the two sessions, over
 * those assessed in both. Null with one session, or without such skills.
 */
export function childChanges(
  index: CenterIndex,
  childId: number,
  chosen: SessionSelection,
): ChangeCounts | null {
  if (chosen.from === null) return null;
  const counts = emptyChanges();
  let compared = 0;
  for (const ref of index.competencies) {
    const from = index.level(childId, ref.competency.id, chosen.from);
    const to = index.level(childId, ref.competency.id, chosen.to);
    if (from && to) {
      counts[compareLevels(from, to)]++;
      compared++;
    }
  }
  return compared ? counts : null;
}

// Who needs help, and in what

/**
 * Why a child needs focused help in a competency, most urgent first:
 * - `down`: their level went down since the first chosen session;
 * - `beginning`: they are (still) at Beginning.
 * Kept to these two on purpose: with 17 competencies, wider rules (such as "no change at
 * Progressing") flag nearly every child, and the list stops pointing at anyone.
 */
export type SupportReason = 'down' | 'beginning';

export const SUPPORT_REASONS: readonly SupportReason[] = ['down', 'beginning'];

export function supportReason(from: Level | null, to: Level | null): SupportReason | null {
  if (!to) return null;
  if (from && compareLevels(from, to) === 'down') return 'down';
  if (to === 'beginning') return 'beginning';
  return null;
}

export interface SupportItem extends CompetencyRef {
  reason: SupportReason;
  from: Level | null;
  to: Level;
}

export interface ChildSupport {
  child: DashboardChild;
  items: SupportItem[];
  counts: Record<SupportReason, number>;
  /** Needs focused help: see FOCUS. */
  focus: boolean;
}

/**
 * Which children need focused help: a score of at least `minScore`, counting each competency
 * at Beginning once and each that went down `downWeight` times. So: Beginning in three
 * competencies, or down in two, or down in one and Beginning in another. Nearly every child
 * is at Beginning in some competency mid-year; this picks out the ones behind in several.
 */
export const FOCUS = { minScore: 3, downWeight: 2 } as const;

export function focusScore(counts: Record<SupportReason, number>): number {
  return counts.beginning + counts.down * FOCUS.downWeight;
}

function reasonOrder(reason: SupportReason): number {
  return SUPPORT_REASONS.indexOf(reason);
}

/**
 * Every child with a competency to work on, most urgent first. `focus` marks those who
 * need focused help; the others still count for their competencies (supportBySkill).
 */
export function supportByChild(index: CenterIndex, chosen: SessionSelection): ChildSupport[] {
  return index.children
    .map((child) => {
      const items: SupportItem[] = [];
      for (const ref of index.competencies) {
        const to = index.level(child.id, ref.competency.id, chosen.to);
        const from = index.level(child.id, ref.competency.id, chosen.from);
        const reason = supportReason(from, to);
        if (reason && to) items.push({ ...ref, reason, from, to });
      }
      items.sort((a, b) => reasonOrder(a.reason) - reasonOrder(b.reason));
      const counts: Record<SupportReason, number> = { down: 0, beginning: 0 };
      for (const item of items) counts[item.reason]++;
      return { child, items, counts, focus: focusScore(counts) >= FOCUS.minScore };
    })
    .filter((entry) => entry.items.length > 0)
    .sort(
      (a, b) =>
        focusScore(b.counts) - focusScore(a.counts) ||
        b.counts.down - a.counts.down ||
        a.child.name.localeCompare(b.child.name),
    );
}

export interface SkillSupport extends CompetencyRef {
  children: { child: DashboardChild; reason: SupportReason; from: Level | null; to: Level }[];
}

/** The same, by competency: which skills most children need help in, and who. */
export function supportBySkill(index: CenterIndex, supports: ChildSupport[]): SkillSupport[] {
  const bySkill = new Map<number, SkillSupport>();
  for (const { child, items } of supports) {
    for (const item of items) {
      let entry = bySkill.get(item.competency.id);
      if (!entry) {
        entry = { competency: item.competency, domain: item.domain, children: [] };
        bySkill.set(item.competency.id, entry);
      }
      entry.children.push({ child, reason: item.reason, from: item.from, to: item.to });
    }
  }
  const order = new Map(index.competencies.map((ref, i) => [ref.competency.id, i]));
  return [...bySkill.values()]
    .map((entry) => ({
      ...entry,
      children: entry.children.sort(
        (a, b) =>
          reasonOrder(a.reason) - reasonOrder(b.reason) || a.child.name.localeCompare(b.child.name),
      ),
    }))
    .sort(
      (a, b) =>
        b.children.length - a.children.length ||
        (order.get(a.competency.id) ?? 0) - (order.get(b.competency.id) ?? 0),
    );
}

// At a glance

export interface Glance {
  children: number;
  girls: number;
  boys: number;
  /** The last chosen session. */
  session: SessionNumber;
  /** In that session: children assessed in every competency, in some, in none. */
  complete: number;
  partial: number;
  notStarted: number;
  /**
   * Children who went up, stayed or went down, and those not at a level in both sessions, as
   * the average per skill over every skill. Null with one session.
   */
  progress: Progress | null;
  /** Children who need focused help. */
  needHelp: number;
}

export type AssessStatus = 'complete' | 'partial' | 'none';

function assessedIn(index: CenterIndex, childId: number, session: SessionNumber): number {
  return index.competencies.filter((ref) => index.result(childId, ref.competency.id, session))
    .length;
}

/** Share of the children with at least one result in a session (0–1). */
export function assessedShare(index: CenterIndex, session: SessionNumber): number {
  if (!index.children.length) return 0;
  const assessed = index.children.filter((child) => assessedIn(index, child.id, session) > 0);
  return assessed.length / index.children.length;
}

function statusOf(assessed: number, total: number): AssessStatus {
  return assessed === 0 ? 'none' : assessed >= total ? 'complete' : 'partial';
}

export function glance(
  index: CenterIndex,
  chosen: SessionSelection,
  supports: ChildSupport[],
): Glance {
  const total = index.competencies.length;
  const status = { complete: 0, partial: 0, none: 0 };
  for (const child of index.children) {
    status[statusOf(assessedIn(index, child.id, chosen.to), total)]++;
  }
  return {
    children: index.children.length,
    girls: index.children.filter((c) => c.gender === 'Girl').length,
    boys: index.children.filter((c) => c.gender === 'Boy').length,
    session: chosen.to,
    complete: status.complete,
    partial: status.partial,
    notStarted: status.none,
    progress: averageChanges(
      index.competencies.map((ref) => changeOf(index, ref.competency.id, chosen)),
      chosen,
      index.children.length,
    ),
    needHelp: supports.filter((s) => s.focus).length,
  };
}

// One bar per chosen session

/** How many children are at each level in one session ("none": not assessed). */
export interface LevelRow {
  session: SessionNumber;
  counts: StandingCounts;
  /** Everyone counted: the centre's children. */
  total: number;
}

function standingsAt(
  index: CenterIndex,
  competencyId: number,
  session: SessionNumber,
): StandingCounts {
  const counts = emptyStandings();
  for (const child of index.children) {
    const result = index.result(child.id, competencyId, session);
    counts[result ? (result.level ?? 'other') : 'none']++;
  }
  return counts;
}

/**
 * The children at each level on average per skill, one card per chosen session: the children
 * at a level in every skill, added up, divided by the number of skills (in whole children).
 */
export function averageRows(index: CenterIndex, chosen: SessionSelection): LevelRow[] {
  return chosen.sessions.map((session) => {
    const sum = emptyStandings();
    for (const ref of index.competencies) {
      const skill = standingsAt(index, ref.competency.id, session);
      for (const standing of STANDINGS) sum[standing] += skill[standing];
    }
    return {
      session,
      counts: perSkillStandings(sum, index.competencies.length),
      total: index.children.length,
    };
  });
}

// Domains and their competencies, session against session

export interface SkillBars extends CompetencyRef {
  /** The children at each level, one bar per chosen session. */
  bars: LevelRow[];
  /** Children who went up, stayed or went down, first chosen session to last (null with one). */
  change: ChangeCounts | null;
  /** Children who need help in this competency. */
  needHelp: number;
}

export interface DomainRow {
  domain: Domain;
  /** Its skills' changes, as the average per skill (null with one session). */
  change: Progress | null;
  /** Its skills' children who need help, as the average per skill. */
  needHelp: number;
  skills: SkillBars[];
}

function changeOf(
  index: CenterIndex,
  competencyId: number,
  chosen: SessionSelection,
): ChangeCounts | null {
  if (chosen.from === null) return null;
  const counts = emptyChanges();
  for (const child of index.children) {
    const from = index.level(child.id, competencyId, chosen.from);
    const to = index.level(child.id, competencyId, chosen.to);
    if (from && to) counts[compareLevels(from, to)]++;
  }
  return counts;
}

/** Several skills' changes as the average per skill; null with one session. */
function averageChanges(
  changes: readonly (ChangeCounts | null)[],
  chosen: SessionSelection,
  children: number,
): Progress | null {
  if (chosen.from === null) return null;
  const sum = changes.reduce<ChangeCounts>(
    (total, change) => addChanges(total, change ?? emptyChanges()),
    emptyChanges(),
  );
  return perSkillProgress(sum, children, changes.length);
}

/** Each domain and its competencies: the children at each level in every chosen session. */
export function domainRows(
  index: CenterIndex,
  chosen: SessionSelection,
  skills: readonly SkillSupport[],
): DomainRow[] {
  const helpBySkill = new Map(skills.map((s) => [s.competency.id, s.children.length]));
  const children = index.children.length;
  return index.domains.map((domain) => {
    const skillBars: SkillBars[] = domain.competencies.map((competency) => ({
      competency,
      domain,
      bars: chosen.sessions.map((session) => ({
        session,
        counts: standingsAt(index, competency.id, session),
        total: children,
      })),
      change: changeOf(index, competency.id, chosen),
      needHelp: helpBySkill.get(competency.id) ?? 0,
    }));
    return {
      domain,
      change: averageChanges(
        skillBars.map((s) => s.change),
        chosen,
        children,
      ),
      needHelp: perSkill(
        skillBars.reduce((sum, s) => sum + s.needHelp, 0),
        skillBars.length,
      ),
      skills: skillBars,
    };
  });
}

// Each child

export interface ChildRow {
  child: DashboardChild;
  /** Competencies assessed in the last chosen session, of `total`. */
  assessed: number;
  total: number;
  status: AssessStatus;
  /** How many of their skills are at each level in the last chosen session. */
  levels: LevelCounts;
  /** How many of their skills went up, stayed or went down, first chosen session to last. */
  changes: ChangeCounts | null;
  /** More of their skills went up than down (`up`), more went down (`down`), or neither. */
  change: Change | null;
  /** Competencies to work on, and whether the child needs focused help. */
  needHelp: number;
  focus: boolean;
  /** For sorting: higher needs help sooner. */
  score: number;
}

export function childRows(
  index: CenterIndex,
  chosen: SessionSelection,
  supports: readonly ChildSupport[],
): ChildRow[] {
  const helpByChild = new Map(supports.map((s) => [s.child.id, s]));
  const total = index.competencies.length;
  return index.children.map((child) => {
    const assessed = assessedIn(index, child.id, chosen.to);
    const help = helpByChild.get(child.id);
    const changes = childChanges(index, child.id, chosen);
    return {
      child,
      assessed,
      total,
      status: statusOf(assessed, total),
      levels: childLevels(index, child.id, chosen.to),
      changes,
      change: changes && overallChange(changes),
      needHelp: help?.items.length ?? 0,
      focus: help?.focus ?? false,
      score: help ? focusScore(help.counts) : 0,
    };
  });
}

export interface ReportItem extends CompetencyRef {
  /** Index 0 is session 1. */
  sessions: (ChildResult | null)[];
  change: Change | null;
  support: SupportReason | null;
}

export interface ChildReport {
  child: DashboardChild;
  /** Their skills at each level per session (index 0 is session 1); null without results. */
  levels: (LevelCounts | null)[];
  /** How many of their skills went up, stayed or went down, first chosen session to last. */
  changes: ChangeCounts | null;
  /** The competencies to work on, most urgent first. */
  help: SupportItem[];
  /** Competencies not assessed yet in the last chosen session. */
  pending: CompetencyRef[];
  domains: { domain: Domain; items: ReportItem[] }[];
}

/** One child's report card: every competency, session by session. */
export function childReport(
  index: CenterIndex,
  chosen: SessionSelection,
  childId: number,
): ChildReport | null {
  const child = index.children.find((c) => c.id === childId);
  if (!child) return null;
  const pending: CompetencyRef[] = [];
  const help: SupportItem[] = [];
  const domains = index.domains.map((domain) => ({
    domain,
    items: domain.competencies.map((competency): ReportItem => {
      const from = index.level(child.id, competency.id, chosen.from);
      const to = index.level(child.id, competency.id, chosen.to);
      if (!index.result(child.id, competency.id, chosen.to)) pending.push({ competency, domain });
      const support = supportReason(from, to);
      if (support && to) help.push({ competency, domain, reason: support, from, to });
      return {
        competency,
        domain,
        sessions: SESSION_NUMBERS.map((n) => index.result(child.id, competency.id, n)),
        change: from && to ? compareLevels(from, to) : null,
        support,
      };
    }),
  }));
  return {
    child,
    levels: SESSION_NUMBERS.map((n) =>
      index.competencies.some((ref) => index.result(child.id, ref.competency.id, n))
        ? childLevels(index, child.id, n)
        : null,
    ),
    changes: childChanges(index, child.id, chosen),
    help: help.sort((a, b) => reasonOrder(a.reason) - reasonOrder(b.reason)),
    pending,
    domains,
  };
}

/** Everything the centre's dashboard shows for the chosen sessions. */
export interface CenterView {
  chosen: SessionSelection;
  glance: Glance;
  /** The children at each level on average per skill, one card per chosen session. */
  levels: LevelRow[];
  /** Children who need focused help, most urgent first. */
  support: ChildSupport[];
  /** Every competency someone needs help in, with everyone who does. */
  skills: SkillSupport[];
  /** Each domain and its skills (the overview and the Excel export). */
  domains: DomainRow[];
  children: ChildRow[];
}

export function centerView(index: CenterIndex, chosen: SessionSelection): CenterView {
  const all = supportByChild(index, chosen);
  const skills = supportBySkill(index, all);
  return {
    chosen,
    glance: glance(index, chosen, all),
    levels: averageRows(index, chosen),
    support: all.filter((s) => s.focus),
    skills,
    domains: domainRows(index, chosen, skills),
    children: childRows(index, chosen, all),
  };
}
