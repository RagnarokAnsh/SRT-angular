import type { Domain } from '@core/models/competency';
import type { AreaInfo } from '@core/models/dashboard';

import { type CentreSummary, type ChildSummary, type Tally, type Tallied, tally } from './rules';

/** What an area page lists: its centres, sectors, projects or districts. */
export type GroupLevel = 'center' | 'sector' | 'project' | 'district';

export interface GroupKey {
  districtId: number | null;
  project: string | null;
  sector: string | null;
  centreId: number | null;
}

export interface Group extends Tallied {
  level: GroupLevel;
  key: GroupKey;
  name: string;
  /** The worker (centre), supervisor (sector), CDPO (project) or DPO (district). */
  lead: string;
  district: string;
  project: string;
  sector: string;
  centres: CentreSummary[];
  children: ChildSummary[];
  tally: Tally;
}

/** An area loaded: where it is, every centre in it, and who leads each part. */
export interface AreaBundle {
  info: AreaInfo;
  centres: CentreSummary[];
  /** Leads by `leadKey(level, key)`. */
  leads: ReadonlyMap<string, string>;
  /** Centres that couldn't be loaded. */
  failed: number;
}

const norm = (value: string | null | undefined) => (value ?? '').trim().toLowerCase();

export function leadKey(level: GroupLevel, key: Partial<GroupKey>): string {
  switch (level) {
    case 'district':
      return `d:${key.districtId ?? ''}`;
    case 'project':
      return `p:${key.districtId ?? ''}|${norm(key.project)}`;
    case 'sector':
      return `s:${key.districtId ?? ''}|${norm(key.project)}|${norm(key.sector)}`;
    case 'center':
      return `c:${key.centreId ?? ''}`;
  }
}

function keyOf(centre: CentreSummary, level: GroupLevel): GroupKey {
  return {
    districtId: centre.districtId,
    project: level === 'district' ? null : centre.project,
    sector: level === 'sector' || level === 'center' ? centre.sector : null,
    centreId: level === 'center' ? centre.id : null,
  };
}

function nameOf(centre: CentreSummary, level: GroupLevel): string {
  switch (level) {
    case 'district':
      return centre.district;
    case 'project':
      return centre.project;
    case 'sector':
      return centre.sector;
    case 'center':
      return centre.name;
  }
}

/** The centres grouped by district, project, sector or centre, in name order. */
export function groupCentres(
  centres: readonly CentreSummary[],
  level: GroupLevel,
  domains: readonly Domain[],
  leads: ReadonlyMap<string, string>,
): Group[] {
  const groups = new Map<string, { key: GroupKey; centres: CentreSummary[] }>();
  for (const centre of centres) {
    const key = keyOf(centre, level);
    const id = leadKey(level, key);
    const group = groups.get(id) ?? { key, centres: [] };
    group.centres.push(centre);
    groups.set(id, group);
  }
  return [...groups.entries()]
    .map(([id, { key, centres: list }]) => {
      const first = list[0];
      const children = list.flatMap((c) => c.children);
      return {
        level,
        key,
        name: nameOf(first, level) || '—',
        lead: level === 'center' ? first.worker || leads.get(id) || '' : (leads.get(id) ?? ''),
        district: first.district,
        project: first.project,
        sector: first.sector,
        centres: list,
        children,
        tally: tally(children, domains),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The centres of a bundle that lie in a narrower area (a sector of a project, …). */
export function centresIn(
  centres: readonly CentreSummary[],
  area: { districtId?: number | null; project?: string | null; sector?: string | null },
): CentreSummary[] {
  return centres.filter(
    (c) =>
      (area.districtId == null || c.districtId === area.districtId) &&
      (!area.project || norm(c.project) === norm(area.project)) &&
      (!area.sector || norm(c.sector) === norm(area.sector)),
  );
}
