import type { Competency, Domain } from '@core/models/competency';
import type { AreaDashboardData, CenterDashboardData } from '@core/models/dashboard';

import { type ExportText, areaSheets, centerSheets, fileSafe } from './dashboard-export';
import { buildAreaView } from './model/area-model';
import { CenterIndex, centerView } from './model/center-model';
import { selection } from './model/sessions';

const seriation: Competency = {
  id: 1,
  name: 'Seriation',
  description: '',
  domainId: 1,
  domainName: 'Cognitive',
  slug: 'seriation',
};
const patterns: Competency = { ...seriation, id: 2, name: 'Patterns', slug: 'patterns' };
const domains: Domain[] = [
  { id: 1, name: 'Cognitive', slug: 'cognitive', competencies: [seriation, patterns] },
];

/** Translation keys come back with their parameters, so the tests see what was asked for. */
const txt: ExportText = {
  t: (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key),
  competencyName: (c) => c.name,
  domainName: (d) => d.name,
  formatDate: (iso) => iso ?? '',
};

const values = (cells: (object | null)[]) =>
  cells.map((cell) => (cell as { value?: unknown } | null)?.value ?? null);

describe('centerSheets', () => {
  const data: CenterDashboardData = {
    center: {
      id: 1,
      name: 'Shivaji Nagar AWC',
      code: '',
      project: '',
      sector: '',
      district: '',
      state: '',
      workers: [],
    },
    children: [
      { id: 1, name: 'Asha\u0007 Devi', gender: 'Girl', dateOfBirth: '2021-01-01' },
      { id: 2, name: 'Ravi', gender: 'Boy', dateOfBirth: null },
    ],
    results: [
      { childId: 1, competencyId: 1, session: 1, level: 'advancing', date: '2026-07-01' },
      { childId: 1, competencyId: 1, session: 2, level: 'progressing', date: '2026-09-01' },
      { childId: 1, competencyId: 2, session: 1, level: 'beginning', date: '2026-07-01' },
      { childId: 1, competencyId: 2, session: 2, level: 'beginning', date: '2026-09-01' },
      { childId: 2, competencyId: 1, session: 1, level: null, date: '2026-07-01' },
    ],
  };
  const index = new CenterIndex(data, domains);
  const view = centerView(index, selection([1, 2])!);
  const sheets = centerSheets({ index, view, today: '2026-10-15' }, txt);

  it('writes the summary, the children, every result and who needs help', () => {
    expect(sheets.map((s) => s.name)).toEqual([
      'dashboard.export.sheetSummary',
      'dashboard.export.sheetChildren',
      'dashboard.export.sheetAssessments',
      'dashboard.export.sheetHelp',
    ]);
  });

  it('counts every level per competency and session, so each row adds up', () => {
    const rows = sheets[0].rows.map(values);
    const s1 = rows.find((r) => r[1] === 'Seriation' && String(r[2]).includes('"n":1'))!;
    // Beginning, Progressing, Advancing, School Ready, other, not assessed: 2 children.
    expect(s1.slice(3, 9)).toEqual([0, 0, 1, 0, 1, 0]);
  });

  it('removes characters that would make the file unreadable', () => {
    expect(values(sheets[1].rows[1])[0]).toBe('Asha Devi');
  });

  it('marks a stored value that is not a level as another result', () => {
    const ravi = sheets[2].rows.map(values).find((r) => r[0] === 'Ravi')!;
    expect(ravi[3]).toBe('dashboard.otherResult');
  });

  it('lists who needs help, in which competency, and why', () => {
    expect(sheets[3].rows.slice(1).map(values)).toEqual([
      [
        'Asha Devi',
        'Seriation',
        'Cognitive',
        'dashboard.help.reason.down',
        'levels.advancing.label',
        'levels.progressing.label',
      ],
      [
        'Asha Devi',
        'Patterns',
        'Cognitive',
        'dashboard.help.reason.beginning',
        'levels.beginning.label',
        'levels.beginning.label',
      ],
    ]);
  });
});

describe('areaSheets', () => {
  const data: AreaDashboardData = {
    area: {
      level: 'sector',
      name: 'Beltola',
      state: null,
      district: null,
      project: 'Dispur',
      sector: 'Beltola',
    },
    unitLevel: 'center',
    units: [
      {
        key: { stateId: null, districtId: 16, project: null, sector: null, centerId: 7 },
        name: 'Bhetapara AWC',
        code: 'AWC-7',
        lead: 'Rina Das',
        centers: 1,
        children: 10,
        coverage: [
          { assessed: 10, complete: 10 },
          { assessed: 9, complete: 8 },
          { assessed: 0, complete: 0 },
          { assessed: 0, complete: 0 },
        ],
        competencies: new Map([
          [
            1,
            {
              levels: [
                { beginning: 6, progressing: 4, advancing: 0, schoolReady: 0 },
                { beginning: 2, progressing: 5, advancing: 2, schoolReady: 0 },
                { beginning: 0, progressing: 0, advancing: 0, schoolReady: 0 },
                { beginning: 0, progressing: 0, advancing: 0, schoolReady: 0 },
              ],
              changes: { '1-2': { up: 6, same: 3, down: 0 } },
            },
          ],
        ]),
      },
    ],
  };
  const view = buildAreaView(data, domains, selection([1, 2])!);
  const sheets = areaSheets(
    { area: data.area, unitLevel: 'center', view, domains, today: '2026-10-15' },
    txt,
  );

  it('writes the summary, the units and every competency per unit', () => {
    expect(sheets).toHaveLength(3);
    const unit = values(sheets[1].rows[1]);
    expect(unit.slice(0, 5)).toEqual(['Bhetapara AWC', 'Rina Das', 10, 9, 8]);
    // Ends with the skills the unit needs support in.
    expect(values(sheets[1].rows[0]).at(-1)).toBe('dashboard.export.supportIn');
    expect(unit).toHaveLength(values(sheets[1].rows[0]).length);
    const skills = sheets[2].rows.map(values);
    expect(skills[0]).toEqual(['dashboard.area.unit.center', 'Seriation', 'Patterns']);
    // % at Beginning: 2 of 9 results, a whole percent as on screen; Patterns has no results.
    expect(skills[1]).toEqual(['Bhetapara AWC', 22, null]);
  });
});

describe('fileSafe', () => {
  it('keeps letters of any script with their vowel signs', () => {
    expect(fileSafe('शिवाजी नगर')).toBe('शिवाजी-नगर');
    expect(fileSafe('Shivaji Nagar AWC (Sector 4)')).toBe('shivaji-nagar-awc-sector-4');
  });

  it('is never empty and never too long', () => {
    expect(fileSafe('---')).toBe('centre');
    expect(fileSafe('a '.repeat(100)).length).toBeLessThanOrEqual(60);
    expect(fileSafe('a '.repeat(100)).endsWith('-')).toBe(false);
  });
});
