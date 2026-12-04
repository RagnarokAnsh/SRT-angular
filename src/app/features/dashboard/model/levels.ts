import type { ChangeCounts, LevelCounts } from '@core/models/dashboard';
import { LEVELS, type Level } from '@core/models/level';

/** Where a child stands in one session: a level, a stored value that isn't one, or nothing. */
export type Standing = Level | 'other' | 'none';

export const STANDINGS: readonly Standing[] = [...LEVELS, 'other', 'none'];

/** Counts per standing (levels, other, not assessed). */
export type StandingCounts = Record<Standing, number>;

export type Change = 'up' | 'same' | 'down';

export function emptyLevels(): LevelCounts {
  return { beginning: 0, progressing: 0, advancing: 0, schoolReady: 0 };
}

export function emptyStandings(): StandingCounts {
  return { beginning: 0, progressing: 0, advancing: 0, schoolReady: 0, other: 0, none: 0 };
}

export function emptyChanges(): ChangeCounts {
  return { up: 0, same: 0, down: 0 };
}

/**
 * Whether a child moved up, stayed or moved down between two levels. Levels are only ever
 * compared in their order (Beginning, Progressing, Advancing, School Ready): the dashboards
 * count children at each level and never turn levels into numbers or averages.
 */
export function compareLevels(from: Level, to: Level): Change {
  const difference = LEVELS.indexOf(to) - LEVELS.indexOf(from);
  return difference > 0 ? 'up' : difference < 0 ? 'down' : 'same';
}

/** Several skills' changes in one word: more went up than down, more down than up, or neither. */
export function overallChange(counts: ChangeCounts): Change {
  return counts.up > counts.down ? 'up' : counts.down > counts.up ? 'down' : 'same';
}

export function totalOf(counts: LevelCounts): number {
  return LEVELS.reduce((sum, level) => sum + counts[level], 0);
}

/**
 * A count over several skills as the average per skill, in whole children: e.g. the children at
 * Beginning in every skill, added up, divided by the number of skills.
 */
export function perSkill(total: number, skills: number): number {
  return skills > 0 ? Math.round(total / skills) : 0;
}

/**
 * Counts added up over several skills, each as the average per skill in whole children, still
 * adding up to the children counted. Rounding each average on its own can lose or add a child:
 * 2.24, 7.65, 11.29, 6.35 and 1.47 make 29 children but round to 28. So each is rounded down,
 * and the children left over go to the largest remainders (the first of equal ones).
 */
export function perSkillParts<K extends string>(
  sum: Readonly<Record<K, number>>,
  keys: readonly K[],
  skills: number,
): Record<K, number> {
  const parts = {} as Record<K, number>;
  for (const key of keys) parts[key] = skills > 0 ? Math.floor(sum[key] / skills) : 0;
  if (skills <= 0) return parts;
  const total = Math.round(keys.reduce((n, key) => n + sum[key], 0) / skills);
  const left = total - keys.reduce((n, key) => n + parts[key], 0);
  const byRemainder = [...keys].sort((a, b) => (sum[b] % skills) - (sum[a] % skills));
  for (const key of byRemainder.slice(0, left)) parts[key]++;
  return parts;
}

/** Standings added up over several skills, as the average per skill (see perSkillParts). */
export function perSkillStandings(sum: StandingCounts, skills: number): StandingCounts {
  return perSkillParts(sum, STANDINGS, skills);
}

/** How every child's level changed: up, same, down, or "none" when not at a level in both. */
export type Progress = Record<Change | 'none', number>;

export const PROGRESS: readonly (Change | 'none')[] = ['up', 'same', 'down', 'none'];

/**
 * Changes added up over several skills, and the children not compared in them, as the average
 * per skill (see perSkillParts): the four add up to the children.
 */
export function perSkillProgress(sum: ChangeCounts, children: number, skills: number): Progress {
  const none = Math.max(0, children * skills - (sum.up + sum.same + sum.down));
  return perSkillParts({ ...sum, none }, PROGRESS, skills);
}

/** Changes added up over several skills, as the average per skill (see perSkill). */
export function perSkillChanges(sum: ChangeCounts, skills: number): ChangeCounts {
  return {
    up: perSkill(sum.up, skills),
    same: perSkill(sum.same, skills),
    down: perSkill(sum.down, skills),
  };
}

/** Share (0–1) of the results counted that are at `level`, or null when none are counted. */
export function shareAt(counts: LevelCounts, level: Level): number | null {
  const total = totalOf(counts);
  return total > 0 ? counts[level] / total : null;
}

export function addLevels(a: LevelCounts, b: LevelCounts): LevelCounts {
  return {
    beginning: a.beginning + b.beginning,
    progressing: a.progressing + b.progressing,
    advancing: a.advancing + b.advancing,
    schoolReady: a.schoolReady + b.schoolReady,
  };
}

export function addChanges(a: ChangeCounts, b: ChangeCounts): ChangeCounts {
  return { up: a.up + b.up, same: a.same + b.same, down: a.down + b.down };
}

/** Level counts as a bar: everyone not counted at a level is "not assessed". */
export function toStandings(counts: LevelCounts, total: number): StandingCounts {
  return { ...counts, other: 0, none: Math.max(0, total - totalOf(counts)) };
}

/** Share as a whole-number percentage (0 when there is nothing to divide). */
export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}
