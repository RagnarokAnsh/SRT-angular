import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { TEST_API, setupHttpTesting } from '../../../testing/http';
import type { ApiAreaDashboard, ApiCenterDashboard } from '../models/dashboard';
import {
  DashboardApi,
  areaParams,
  toApiLevel,
  toAreaDashboard,
  toCenterDashboard,
} from './dashboard-api';
import { UnexpectedResponseError } from './parse';

const centerBody: ApiCenterDashboard = {
  center: {
    id: 12,
    name: ' Bhetapara AWC ',
    code: 'AWC-12',
    project: 'Dispur',
    sector: 'Beltola',
    district: { id: 16, name: 'Kamrup Metropolitan' },
    state: { id: 4, name: 'Assam' },
    workers: [{ id: 5, name: 'Rina Das' }],
  },
  children: [
    { id: 101, name: 'Ananya Das', gender: 'girl', date_of_birth: '2021-03-14' },
    { id: 102, name: 'Bishal Bora', gender: 'Boy', date_of_birth: null },
  ],
  results: [
    { child_id: 101, competency_id: 1, session: 1, level: 2, date: '2026-07-01' },
    { child_id: 101, competency_id: 1, session: 2, level: 4, date: '2026-09-01' },
    { child_id: 102, competency_id: 1, session: 1, level: null, date: '2026-07-01' },
  ],
  generated_at: '2026-10-15T10:00:00+05:30',
};

const areaBody: ApiAreaDashboard = {
  area: {
    level: 'project',
    name: 'Dispur',
    state: { id: 4, name: 'Assam' },
    district: { id: 16, name: 'Kamrup Metropolitan' },
    project: 'Dispur',
    sector: null,
  },
  unit_level: 'sector',
  units: [
    {
      key: { district_id: 16, project: 'Dispur', sector: 'Beltola' },
      name: 'Beltola',
      lead: 'Mitali Bora',
      centers: 12,
      children: 240,
      coverage: [
        { session: 1, assessed: 230, complete: 220 },
        { session: 2, assessed: 200, complete: 150 },
      ],
      competencies: [
        {
          competency_id: 1,
          levels: [
            [100, 80, 40, 10],
            [60, 90, 60, 20],
          ],
          changes: { '1-2': [90, 100, 10], '1-3': [120, 70, 8], '5-1': [1, 1, 1] },
        },
      ],
    },
  ],
  generated_at: '2026-10-15T10:00:00+05:30',
};

describe('dashboard API parsing', () => {
  it('reads levels sent as 1–4, and the stored text too', () => {
    expect(toApiLevel(1)).toBe('beginning');
    expect(toApiLevel('4')).toBe('schoolReady');
    expect(toApiLevel('School Ready')).toBe('schoolReady');
    expect(toApiLevel(5)).toBeNull();
    expect(toApiLevel(null)).toBeNull();
  });

  it('reads a centre with its children and results', () => {
    const data = toCenterDashboard(centerBody);
    expect(data.center).toEqual({
      id: 12,
      name: 'Bhetapara AWC',
      code: 'AWC-12',
      project: 'Dispur',
      sector: 'Beltola',
      district: 'Kamrup Metropolitan',
      state: 'Assam',
      workers: ['Rina Das'],
    });
    expect(data.children[0]).toEqual({
      id: 101,
      name: 'Ananya Das',
      gender: 'Girl',
      dateOfBirth: '2021-03-14',
      symbol: '',
    });
    expect(data.results.map((r) => r.level)).toEqual(['progressing', 'schoolReady', null]);
  });

  it('skips rows it cannot use, and accepts a { data } wrapper', () => {
    const data = toCenterDashboard({
      data: {
        ...centerBody,
        children: [{ id: 'x', name: 'No id' }, ...centerBody.children],
        results: [{ child_id: 101, competency_id: 1, session: 7, level: 2 }],
      },
    });
    expect(data.children.map((c) => c.id)).toEqual([101, 102]);
    expect(data.results).toEqual([]);
  });

  it('refuses an answer without a centre', () => {
    expect(() => toCenterDashboard({ children: [] })).toThrow(UnexpectedResponseError);
    expect(() => toCenterDashboard({ status: false })).toThrow(UnexpectedResponseError);
  });

  it('reads an area, filling in the sessions the server left out', () => {
    const data = toAreaDashboard(areaBody, 'project');
    expect(data.unitLevel).toBe('sector');
    const [unit] = data.units;
    expect(unit.key).toEqual({
      stateId: null,
      districtId: 16,
      project: 'Dispur',
      sector: 'Beltola',
      centerId: null,
    });
    expect(unit.coverage).toHaveLength(4);
    expect(unit.coverage[3]).toEqual({ assessed: 0, complete: 0 });
    const counts = unit.competencies.get(1)!;
    expect(counts.levels).toHaveLength(4);
    expect(counts.levels[1]).toEqual({
      beginning: 60,
      progressing: 90,
      advancing: 60,
      schoolReady: 20,
    });
    // Keyed by the two sessions compared; keys that aren't a pair of sessions are dropped.
    expect(counts.changes).toEqual({
      '1-2': { up: 90, same: 100, down: 10 },
      '1-3': { up: 120, same: 70, down: 8 },
    });
  });

  it('reads changes sent as a list as neighbouring sessions', () => {
    const data = toAreaDashboard(
      {
        ...areaBody,
        units: [
          {
            ...areaBody.units[0],
            competencies: [
              {
                competency_id: 1,
                levels: [],
                changes: [
                  [1, 2, 3],
                  [4, 5, 6],
                ],
              },
            ],
          },
        ],
      },
      'project',
    );
    expect(data.units[0].competencies.get(1)!.changes).toEqual({
      '1-2': { up: 1, same: 2, down: 3 },
      '2-3': { up: 4, same: 5, down: 6 },
    });
  });

  it('asks for an area by its level and the keys down to it', () => {
    expect(
      areaParams({
        level: 'sector',
        stateId: 4,
        districtId: 16,
        project: 'Dispur',
        sector: 'Beltola',
      }),
    ).toEqual({
      level: 'sector',
      state_id: '4',
      district_id: '16',
      project: 'Dispur',
      sector: 'Beltola',
    });
    expect(
      areaParams({ level: 'district', districtId: 16, project: 'Dispur', sector: 'B' }),
    ).toEqual({
      level: 'district',
      district_id: '16',
    });
  });
});

describe('DashboardApi', () => {
  let http: HttpTestingController;
  let api: DashboardApi;

  beforeEach(() => {
    http = setupHttpTesting();
    api = TestBed.inject(DashboardApi);
  });

  afterEach(() => http.verify());

  it("loads a centre with one request, in the backend's { success, data } wrapper", async () => {
    const result = firstValueFrom(api.center(12));
    http.expectOne(`${TEST_API}/dashboard/center/12`).flush({ success: true, data: centerBody });
    const data = await result;
    expect(data.center.name).toBe('Bhetapara AWC');
    expect(data.children).toHaveLength(2);
  });

  it('reads an area in the same wrapper', async () => {
    const result = firstValueFrom(
      api.area({ level: 'project', districtId: 16, project: 'Dispur' }),
    );
    http
      .expectOne((r) => r.url === `${TEST_API}/dashboard/area`)
      .flush({ success: true, data: areaBody });
    expect((await result).units[0].name).toBe('Beltola');
  });

  it("falls back to the older endpoints while the server doesn't have it", async () => {
    const result = firstValueFrom(api.center(1));
    http
      .expectOne(`${TEST_API}/dashboard/center/1`)
      .flush({ message: 'Not found' }, { status: 404, statusText: 'Not Found' });
    http.expectOne(`${TEST_API}/competencies`).flush({
      status: true,
      data: [
        {
          id: 7,
          name: 'Seriation',
          description: '',
          domain_id: 1,
          domain: { id: 1, domain_name: 'Cognitive' },
        },
      ],
    });
    http.expectOne(`${TEST_API}/children?anganwadi_id=1`).flush([
      { id: 3, name: 'Asha', gender: 'Girl', date_of_birth: '2021-01-01', anganwadi_id: 1 },
      { id: 4, name: 'Other centre', gender: 'Boy', date_of_birth: '2021-01-01', anganwadi_id: 2 },
    ]);
    http
      .expectOne(`${TEST_API}/anganwadi-centers/1`)
      .flush({ id: 1, name: 'Centre 1', code: 'C1' });
    http.expectOne(`${TEST_API}/assessments/anganwadi/1/competency/7`).flush([
      {
        name: 'Asha',
        child_id: 3,
        session_1: { observation: 'Advancing', created_at: '2026-07-01 10:00:00' },
        session_2: '-',
        session_3: '-',
        session_4: '-',
      },
    ]);
    const data = await result;
    expect(data.center.name).toBe('Centre 1');
    expect(data.children.map((c) => c.name)).toEqual(['Asha']);
    expect(data.results).toEqual([
      { childId: 3, competencyId: 7, session: 1, level: 'advancing', date: '2026-07-01' },
    ]);
  });

  it('reports other failures instead of falling back', async () => {
    const result = firstValueFrom(api.center(1)).catch((error: unknown) => error);
    http
      .expectOne(`${TEST_API}/dashboard/center/1`)
      .flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    expect(await result).toMatchObject({ status: 403 });
  });

  it('loads an area with its parameters', async () => {
    const result = firstValueFrom(
      api.area({ level: 'project', districtId: 16, project: 'Dispur' }),
    );
    const req = http.expectOne((r) => r.url === `${TEST_API}/dashboard/area`);
    expect(req.request.params.get('level')).toBe('project');
    expect(req.request.params.get('district_id')).toBe('16');
    expect(req.request.params.get('project')).toBe('Dispur');
    req.flush(areaBody);
    expect((await result).units[0].name).toBe('Beltola');
  });
});
