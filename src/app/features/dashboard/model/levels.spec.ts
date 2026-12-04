import { STANDINGS, perSkillParts, perSkillProgress, perSkillStandings } from './levels';

describe('perSkillParts', () => {
  it('keeps the averages adding up to the children', () => {
    // 29 children in 17 skills: 2.24, 7.65, 11.29 and 6.35 at a level, 1.47 not assessed on
    // average. Rounded one by one they would make 2 + 8 + 11 + 6 + 1 = 28.
    const counts = perSkillStandings(
      { beginning: 38, progressing: 130, advancing: 192, schoolReady: 108, other: 0, none: 25 },
      17,
    );
    expect(counts).toEqual({
      beginning: 2,
      progressing: 8,
      advancing: 11,
      schoolReady: 6,
      other: 0,
      none: 2,
    });
    expect(STANDINGS.reduce((n, s) => n + counts[s], 0)).toBe(29);
  });

  it('gives an equal remainder to the first', () => {
    expect(perSkillParts({ a: 1, b: 1 }, ['a', 'b'], 2)).toEqual({ a: 1, b: 0 });
  });

  it('is all zeros without skills', () => {
    expect(perSkillParts({ a: 3, b: 1 }, ['a', 'b'], 0)).toEqual({ a: 0, b: 0 });
  });
});

describe('perSkillProgress', () => {
  it('counts the children not compared, so the four add up to the children', () => {
    // 29 children in 17 skills: 366 results went up, 77 stayed, 8 went down; 42 not compared.
    expect(perSkillProgress({ up: 366, same: 77, down: 8 }, 29, 17)).toEqual({
      up: 22,
      same: 5,
      down: 0,
      none: 2,
    });
  });
});
