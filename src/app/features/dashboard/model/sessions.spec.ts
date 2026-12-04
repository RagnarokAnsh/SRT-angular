import { changeKey, pickSessions, selection, sessionsKey } from './sessions';

describe('chosen sessions', () => {
  it('sorts the sessions and compares the first with the last', () => {
    expect(selection([3, 1, 2])).toEqual({ sessions: [1, 2, 3], from: 1, to: 3 });
    expect(selection([2])).toEqual({ sessions: [2], from: null, to: 2 });
    expect(selection([])).toBeNull();
    expect(selection([7])).toBeNull();
  });

  it('writes and reads them in the address', () => {
    expect(sessionsKey(selection([1, 3])!)).toBe('1,3');
    expect(pickSessions([1, 2, 3], '1,3')).toEqual({ sessions: [1, 3], from: 1, to: 3 });
  });

  it('ignores sessions in the address that have no results', () => {
    expect(pickSessions([1, 2], '2,4')).toEqual({ sessions: [2], from: null, to: 2 });
  });

  it('opens on every session that is mostly done, leaving out one that has only started', () => {
    const share = (session: number) => ({ 1: 0.97, 2: 0.9, 3: 0.3 })[session] ?? 0;
    expect(pickSessions([1, 2, 3], undefined, share)).toEqual({ sessions: [1, 2], from: 1, to: 2 });
    // Nothing is mostly done yet: every session with results.
    expect(pickSessions([1, 2], undefined, () => 0.1)).toEqual({
      sessions: [1, 2],
      from: 1,
      to: 2,
    });
    expect(pickSessions([], undefined)).toBeNull();
  });

  it('names a change between two sessions as the area API does', () => {
    expect(changeKey(1, 3)).toBe('1-3');
  });
});
