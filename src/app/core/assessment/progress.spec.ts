import type { SessionResult } from '../models/assessment';
import type { Child } from '../models/child';
import { type ChildProgress, lastMeasurements } from './progress';

const child: Child = {
  id: 8,
  name: 'Binod',
  dateOfBirth: '2023-09-01',
  symbol: '',
  heightCm: 56,
  weightKg: 10,
  language: '',
  anganwadiId: 1,
  centerName: null,
  gender: 'Boy',
  awwId: null,
  updatedAt: Date.parse('2026-10-15T04:58:34Z'),
};

function measured(n: 1 | 2, heightCm: number, weightKg: number, at: string): SessionResult {
  return {
    session: n,
    level: 'progressing',
    rawObservation: 'Progressing',
    date: at.slice(0, 10),
    recordedAt: Date.parse(at),
    remarks: '',
    age: null,
    heightCm,
    weightKg,
  };
}

function progress(sessions: SessionResult[], overrides: Partial<Child> = {}): ChildProgress {
  return { child: { ...child, ...overrides }, sessions, nextSession: 2 };
}

describe('lastMeasurements', () => {
  it("uses a session measured after the child's record was saved", () => {
    const p = progress([measured(1, 57, 10.5, '2026-10-15T04:59:43Z')]);
    expect(lastMeasurements(p)).toEqual({ heightCm: 57, weightKg: 10.5 });
  });

  it('uses the record when it was saved after the session (e.g. by another competency)', () => {
    const p = progress([measured(1, 57, 10.5, '2026-10-15T04:59:43Z')], {
      heightCm: 58,
      weightKg: 11,
      updatedAt: Date.parse('2026-10-20T08:00:00Z'),
    });
    expect(lastMeasurements(p)).toEqual({ heightCm: 58, weightKg: 11 });
  });

  it('never goes back to a lower height, even from a newer record', () => {
    const p = progress([measured(1, 60, 12, '2026-10-15T04:59:43Z')], {
      heightCm: 58,
      updatedAt: Date.parse('2026-10-20T08:00:00Z'),
    });
    expect(lastMeasurements(p).heightCm).toBe(60);
  });

  it('trusts the session when the record has no time', () => {
    const p = progress([measured(1, 57, 10.5, '2026-10-15T04:59:43Z')], { updatedAt: null });
    expect(lastMeasurements(p).weightKg).toBe(10.5);
  });

  it('falls back to the record without measured sessions, and to nothing at all', () => {
    expect(lastMeasurements(progress([]))).toEqual({ heightCm: 56, weightKg: 10 });
    expect(lastMeasurements(progress([], { heightCm: null, weightKg: null }))).toEqual({
      heightCm: null,
      weightKg: null,
    });
  });
});
