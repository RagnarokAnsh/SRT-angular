import { SESSION_NUMBERS, type SessionNumber } from '@core/models/assessment';

/**
 * The sessions a dashboard shows, oldest first. Changes ("went up", "went down") compare the
 * first chosen session with the last; `from` is null when only one session is chosen.
 */
export interface SessionSelection {
  sessions: SessionNumber[];
  from: SessionNumber | null;
  to: SessionNumber;
}

/**
 * A session counts as under way, not done, until this share of the children has been
 * assessed in it: until then the dashboard leaves it out unless it is chosen.
 */
export const READY_SHARE = 0.5;

export function selection(sessions: readonly number[]): SessionSelection | null {
  const sorted = SESSION_NUMBERS.filter((n) => sessions.includes(n));
  if (!sorted.length) return null;
  return {
    sessions: sorted,
    from: sorted.length > 1 ? sorted[0] : null,
    to: sorted[sorted.length - 1],
  };
}

/** How the chosen sessions are written in the address: "1,2". */
export function sessionsKey(chosen: SessionSelection): string {
  return chosen.sessions.join(',');
}

/**
 * The sessions named in the address (those with results); otherwise every session that is
 * mostly done (`assessedShare` at least READY_SHARE), so one that has only just started
 * doesn't make everyone look behind; otherwise every session with results.
 */
export function pickSessions(
  available: readonly SessionNumber[],
  key: string | null | undefined,
  assessedShare?: (session: SessionNumber) => number,
): SessionSelection | null {
  const asked = (key ?? '')
    .split(',')
    .map(Number)
    .filter((n) => available.some((s) => s === n));
  if (asked.length) return selection(asked);
  const ready = assessedShare ? available.filter((s) => assessedShare(s) >= READY_SHARE) : [];
  return selection(ready.length ? ready : available);
}

/** The key of a change between two sessions, as the area API sends them: "1-3". */
export function changeKey(from: SessionNumber, to: SessionNumber): string {
  return `${from}-${to}`;
}
