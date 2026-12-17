import type { IsoDate } from '../util/dates';
import type { SessionNumber } from './assessment';
import type { ChildGender } from './child';
import type { Level } from './level';

// The dashboard API (docs/DASHBOARD-API.md). The wire types mirror the JSON the Laravel API
// sends; the parsed types below are what the pages work with.

// Wire format

/** Levels on the wire: 1 Beginning, 2 Progressing, 3 Advancing, 4 School Ready. */
export type ApiLevel = 1 | 2 | 3 | 4;

export interface ApiNamed {
  id: number;
  name: string;
}

/** GET /dashboard/center/{anganwadi_id}: one centre, every child and every result. */
export interface ApiCenterDashboard {
  center: {
    id: number;
    name: string;
    code: string | null;
    project: string | null;
    sector: string | null;
    district: ApiNamed | null;
    state: ApiNamed | null;
    /** The centre's Anganwadi worker(s). */
    workers: ApiNamed[];
  };
  children: {
    id: number;
    name: string;
    gender: string | null;
    date_of_birth: string | null;
    /** The child's symbol (a letter or mark the child recognises), when the API sends it. */
    symbol?: string | null;
  }[];
  /** One row per child, competency and session that has been assessed. */
  results: {
    child_id: number;
    competency_id: number;
    session: SessionNumber;
    /** Null when the stored observation isn't one of the four levels. */
    level: ApiLevel | null;
    date: string | null;
  }[];
  generated_at: string;
}

/** The levels an area dashboard can be opened at, from the widest. */
export const AREA_LEVELS = ['state', 'district', 'project', 'sector'] as const;
export type AreaLevel = (typeof AREA_LEVELS)[number];

/** What an area is made of: a state of districts, …, a sector of Anganwadi centres. */
export type UnitLevel = 'district' | 'project' | 'sector' | 'center';

export const UNIT_LEVEL: Record<AreaLevel, UnitLevel> = {
  state: 'district',
  district: 'project',
  project: 'sector',
  sector: 'center',
};

/** Query parameters that identify an area (or, in a unit's `key`, one of its units). */
export interface ApiAreaKey {
  state_id?: number;
  district_id?: number;
  project?: string;
  sector?: string;
  anganwadi_id?: number;
}

/** [beginning, progressing, advancing, school_ready] */
export type ApiLevelCounts = [number, number, number, number];
/** [improved, same, declined] */
export type ApiChangeCounts = [number, number, number];

export interface ApiAreaUnit {
  key: ApiAreaKey;
  name: string;
  code?: string | null;
  /** The supervisor (sector), CDPO (project), DPO (district) or worker (centre), if known. */
  lead?: string | null;
  centers: number;
  children: number;
  /** Sessions 1–4 in order: children with at least one result, and with every competency. */
  coverage: { session: SessionNumber; assessed: number; complete: number }[];
  competencies: {
    competency_id: number;
    /** Sessions 1–4 in order: how many children are at each level. */
    levels: ApiLevelCounts[];
    /**
     * Every pair of sessions, keyed "1-2", "1-3", "1-4", "2-3", "2-4", "3-4": children assessed in
     * both sessions who went up, stayed, went down.
     */
    changes: Record<string, ApiChangeCounts>;
  }[];
}

/** GET /dashboard/area?level=…: an area and its units, as counts only. */
export interface ApiAreaDashboard {
  area: {
    level: AreaLevel;
    name: string;
    state: ApiNamed | null;
    district: ApiNamed | null;
    project: string | null;
    sector: string | null;
  };
  unit_level: UnitLevel;
  units: ApiAreaUnit[];
  generated_at: string;
}

// Parsed

export type LevelCounts = Record<Level, number>;

export interface ChangeCounts {
  up: number;
  same: number;
  down: number;
}

export interface DashboardChild {
  id: number;
  name: string;
  gender: ChildGender | null;
  dateOfBirth: IsoDate | null;
  symbol: string;
}

export interface ChildResult {
  childId: number;
  competencyId: number;
  session: SessionNumber;
  level: Level | null;
  date: IsoDate | null;
}

export interface CenterInfo {
  id: number;
  name: string;
  code: string;
  project: string;
  sector: string;
  district: string;
  state: string;
  workers: string[];
}

export interface CenterDashboardData {
  center: CenterInfo;
  children: DashboardChild[];
  results: ChildResult[];
}

/** Where an area dashboard is: the area's own key plus every name above it. */
export interface AreaInfo {
  level: AreaLevel;
  name: string;
  state: ApiNamed | null;
  district: ApiNamed | null;
  project: string | null;
  sector: string | null;
}

export interface UnitKey {
  stateId: number | null;
  districtId: number | null;
  project: string | null;
  sector: string | null;
  centerId: number | null;
}

export interface CompetencyCounts {
  /** Index 0 is session 1. */
  levels: LevelCounts[];
  /** Keyed by the two sessions compared: "1-2", "1-3", … */
  changes: Readonly<Record<string, ChangeCounts>>;
}

export interface SessionCoverage {
  assessed: number;
  complete: number;
}

export interface AreaUnit {
  key: UnitKey;
  name: string;
  code: string;
  lead: string;
  centers: number;
  children: number;
  /** Index 0 is session 1. */
  coverage: SessionCoverage[];
  /** By competency id. */
  competencies: ReadonlyMap<number, CompetencyCounts>;
}

export interface AreaDashboardData {
  area: AreaInfo;
  unitLevel: UnitLevel;
  units: AreaUnit[];
}

/** Which area to load: the level and the keys down to it. */
export interface AreaQuery {
  level: AreaLevel;
  stateId?: number | null;
  districtId?: number | null;
  project?: string | null;
  sector?: string | null;
}
