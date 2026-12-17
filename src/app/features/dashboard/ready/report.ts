import { SESSION_NUMBERS } from '@core/models/assessment';
import type { Domain } from '@core/models/competency';
import type { AreaInfo } from '@core/models/dashboard';
import { LEVELS, type Level } from '@core/models/level';
import type { IsoDate } from '@core/util/dates';

import { type Group, groupCentres } from './area';
import {
  type CentreSummary,
  type ChildSummary,
  STALE_DAYS,
  STANDINGS,
  type Standing,
  type Tally,
  competenciesNeedingHelp,
  daysBetween,
  domainsStruggling,
  needHelpShare,
  schoolReadyShare,
} from './rules';

// The READY Excel reports, one per role, laid out like the client's READY sheets. Every
// number comes from the same rules as the pages (rules.ts). The intervention sheets leave
// "Action taken", "Follow-up date" and "Status" empty, to be filled in by hand.

type Cell = {
  value?: string | number | Date;
  fontWeight?: 'bold';
  type?: StringConstructor | NumberConstructor | DateConstructor;
  format?: string;
  wrap?: boolean;
  backgroundColor?: string;
} | null;
type Row = Cell[];

export interface Sheet {
  name: string;
  rows: Row[];
}

/** What the reports need to word things (ReadyText gives it). */
export interface ReportText {
  t(key: string, params?: Record<string, unknown>): string;
  date(iso: IsoDate | null): string;
  competency(c: { slug: string; name: string }): string;
  domain(d: { slug: string; name: string }): string;
  level(level: Standing | Level | null): string;
  gender(gender: string | null): string;
  age(dateOfBirth: IsoDate | null, today: IsoDate): string;
  reason(result: ChildSummary['results'][number]): string;
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HEADER_FILL = '#E8EEF6';
/** Column widths, in characters: never narrower or wider than these. Longer text wraps. */
const MIN_WIDTH = 8;
const MAX_WIDTH = 46;
/** A long heading counts this much toward its column's width (the rest wraps). */
const HEADER_WIDTH = 18;
const clean = (value: string) => value.replace(CONTROL_CHARS, '');

const bold = (value: string): Cell => ({ value: clean(value), fontWeight: 'bold' });
const text = (value: string | null | undefined): Cell =>
  value ? { value: clean(value), type: String } : null;
const num = (value: number | null | undefined): Cell =>
  value === null || value === undefined ? null : { value, type: Number };
/** A whole percentage, as on screen, kept a number so Excel can sort and add it. */
const pct = (value: number): Cell => ({ value: value / 100, type: Number, format: '0%' });
/** A real Excel date (sortable and filterable), shown as "13 Sep 2026". */
const day = (iso: IsoDate | null | undefined): Cell => {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return { value: new Date(Date.UTC(y, m - 1, d)), type: Date, format: 'dd mmm yyyy' };
};

/** A table's header row: bold, shaded and wrapped, so long headings don't widen a column. */
const header = (...labels: string[]): Row =>
  labels.map((label) => ({
    value: clean(label),
    fontWeight: 'bold',
    backgroundColor: HEADER_FILL,
    wrap: true,
  }));
const pair = (label: string, value: Cell): Row => [text(label), value];

function compareWord(r: ChildSummary['results'][number], t: ReportText['t']): string {
  return r.change ? t(`ready.change.${r.change}`) : '';
}

function yesNo(value: boolean, t: ReportText['t']): string {
  return t(value ? 'ready.report.yes' : 'ready.report.no');
}

// Pieces shared by several reports

function glanceRows(tally: Tally, t: ReportText['t']): Row[] {
  return [
    pair(t('ready.tiles.total'), num(tally.children)),
    pair(t('ready.report.boys'), num(tally.boys)),
    pair(t('ready.report.girls'), num(tally.girls)),
    pair(t('ready.tiles.started'), num(tally.started)),
    pair(t('ready.report.fully'), num(tally.fully)),
    pair(t('ready.tiles.schoolReady'), num(tally.schoolReady)),
    pair(t('ready.report.schoolReadyShare'), pct(schoolReadyShare(tally))),
    pair(t('ready.tiles.needHelp'), num(tally.needHelp)),
    pair(t('ready.report.needHelpShare'), pct(needHelpShare(tally))),
    pair(t('ready.report.competenciesNeedingHelp'), num(competenciesNeedingHelp(tally))),
    pair(t('ready.report.lastUpdated'), day(tally.lastDate)),
  ];
}

function levelRows(tally: Tally, txt: ReportText): Row[] {
  const { t } = txt;
  return [
    [bold(t('ready.how.title'))],
    header(t('ready.report.level'), t('ready.progress.now'), t('ready.progress.first')),
    ...STANDINGS.map((s) => [text(txt.level(s)), num(tally.now[s]), num(tally.first[s])]),
  ];
}

function helpRows(tally: Tally, domains: readonly Domain[], txt: ReportText): Row[] {
  const { t } = txt;
  return [
    [bold(t('ready.helpCompetencies.title'))],
    header(t('ready.report.domain'), t('ready.report.competency'), t('ready.tiles.needHelp')),
    ...domains.flatMap((d) =>
      d.competencies.map((c, i) => [
        text(i === 0 ? txt.domain(d) : ''),
        text(txt.competency(c)),
        num(tally.helpByCompetency.get(c.id) ?? 0),
      ]),
    ),
  ];
}

function domainRows(tally: Tally, domains: readonly Domain[], txt: ReportText): Row[] {
  const { t } = txt;
  const struggles = domainsStruggling(tally, domains, domains.length);
  return [
    [bold(t('ready.domains.title'))],
    header(t('ready.report.domain'), t('ready.tiles.needHelp'), t('ready.domains.hardest')),
    ...domains.map((d) => {
      const s = struggles.find((x) => x.domain.id === d.id);
      return [
        text(txt.domain(d)),
        num(s?.children ?? 0),
        text(s?.hardest ? txt.competency(s.hardest) : ''),
      ];
    }),
  ];
}

function requiredWord(value: boolean, t: ReportText['t']): string {
  return t(value ? 'ready.report.required' : 'ready.report.notRequired');
}

/** Two rows per competency (levels, then dates), the domain named on its first competency.
 * The child's report card also has an empty "Nature of intervention" column. */
function assessmentRows(
  c: ChildSummary,
  txt: ReportText,
  withChild: boolean,
  withNature = false,
): Row[] {
  const { t } = txt;
  return c.results.flatMap((r, i) => {
    const firstOfDomain = i === 0 || c.results[i - 1].domain.id !== r.domain.id;
    const marks = SESSION_NUMBERS.map((n) => r.marks.find((m) => m.session === n) ?? null);
    const who = withChild
      ? [text(i === 0 ? c.child.symbol : ''), text(i === 0 ? c.child.name : '')]
      : [];
    const blank = withChild ? [null, null] : [];
    return [
      [
        ...who,
        text(firstOfDomain ? txt.domain(r.domain) : ''),
        text(txt.competency(r.competency)),
        text(t('ready.report.levelRow')),
        ...marks.map((m) => text(m ? txt.level(m.level) : '')),
        num(r.marks.length),
        text(txt.level(r.latest)),
        text(compareWord(r, t)),
        text(r.latest ? requiredWord(!!r.help, t) : ''),
        ...(withNature ? [null] : []),
      ],
      [...blank, null, null, text(t('ready.report.dateRow')), ...marks.map((m) => day(m?.date))],
    ];
  });
}

function assessmentHeader(txt: ReportText, withChild: boolean, withNature = false): Row {
  const { t } = txt;
  return header(
    ...(withChild ? [t('ready.report.symbol'), t('ready.report.childName')] : []),
    t('ready.report.domain'),
    t('ready.report.competency'),
    '',
    ...SESSION_NUMBERS.map((n) => t('ready.sessionN', { n })),
    t('ready.report.assessments'),
    t('ready.report.latestLevel'),
    t('ready.report.comparison'),
    t('ready.report.needsHelp'),
    ...(withNature ? [t('ready.report.nature')] : []),
  );
}

/** What A1 and the latest assessment are called in the client's sheets. */
function assessmentLegend(t: ReportText['t']): Row[] {
  return [
    [],
    [bold(t('ready.report.legend'))],
    pair(t('ready.report.firstAssessment'), text(t('ready.report.baseline'))),
    pair(t('ready.report.latestAssessment'), text(t('ready.report.endline'))),
  ];
}

const manualHeaders = (t: ReportText['t']) => [
  t('ready.report.actionTaken'),
  t('ready.report.followUp'),
  t('ready.report.status'),
];

function interventionRows(c: ChildSummary, txt: ReportText, withChild: boolean): Row[] {
  return c.help.map((r, i) => [
    ...(withChild ? [text(i === 0 ? c.child.symbol : ''), text(i === 0 ? c.child.name : '')] : []),
    text(txt.domain(r.domain)),
    text(txt.competency(r.competency)),
    text(txt.reason(r)),
    text(txt.level(r.first)),
    text(txt.level(r.latest)),
    day(r.lastDate),
    null,
    null,
    text(txt.t('ready.notStarted')),
  ]);
}

function interventionHeader(txt: ReportText, withChild: boolean): Row {
  const { t } = txt;
  return header(
    ...(withChild ? [t('ready.report.symbol'), t('ready.report.childName')] : []),
    t('ready.report.domain'),
    t('ready.report.competency'),
    t('ready.report.reason'),
    t('ready.report.firstLevel'),
    t('ready.report.latestLevel'),
    t('ready.report.lastAssessment'),
    ...manualHeaders(t),
  );
}

// One child

export interface ChildPlace {
  centre: string;
  sector: string;
  project: string;
  district: string;
  state: string;
}

export function childSheets(
  c: ChildSummary,
  place: ChildPlace,
  domains: readonly Domain[],
  txt: ReportText,
  today: IsoDate,
): Sheet[] {
  const { t } = txt;
  const summary: Row[] = [
    [bold(t('ready.report.child'))],
    pair(t('ready.report.symbol'), text(c.child.symbol)),
    pair(t('ready.report.childName'), text(c.child.name)),
    pair(t('ready.report.gender'), text(txt.gender(c.child.gender))),
    pair(t('ready.report.age'), text(txt.age(c.child.dateOfBirth, today))),
    ...placeRows(place, t),
    pair(t('ready.report.reportDate'), day(today)),
    [],
    [bold(t('ready.report.atGlance'))],
    pair(t('ready.report.checkedOf', { total: c.total }), num(c.assessed)),
    pair(t('ready.report.improved'), num(c.improved.length)),
    pair(t('ready.report.competenciesNeedingHelp'), num(c.help.length)),
    pair(t('ready.report.levelNow'), text(txt.level(c.now))),
    pair(t('ready.tiles.schoolReady'), text(yesNo(c.schoolReady, t))),
    pair(t('ready.report.lastAssessment'), day(c.lastDate)),
    [],
    [bold(t('ready.report.byDomain'))],
    header(
      t('ready.report.domain'),
      t('ready.report.totalCompetencies'),
      t('ready.report.assessed'),
      ...LEVELS.map((l) => txt.level(l)),
      t('ready.notAssessed'),
    ),
    ...domains.map((d) => {
      const results = c.results.filter((r) => r.domain.id === d.id);
      const assessed = results.filter((r) => r.latest);
      return [
        text(txt.domain(d)),
        num(results.length),
        num(assessed.length),
        ...LEVELS.map((l) => num(assessed.filter((r) => r.latest === l).length)),
        num(results.length - assessed.length),
      ];
    }),
  ];
  return [
    { name: t('ready.report.sheet.summary'), rows: summary },
    {
      name: t('ready.report.sheet.assessment'),
      rows: [
        assessmentHeader(txt, false, true),
        ...assessmentRows(c, txt, false, true),
        ...assessmentLegend(t),
      ],
    },
    {
      name: t('ready.report.sheet.intervention'),
      rows: [interventionHeader(txt, false), ...interventionRows(c, txt, false)],
    },
  ];
}

function placeRows(place: Partial<ChildPlace>, t: ReportText['t']): Row[] {
  return [
    ...(place.centre !== undefined ? [pair(t('ready.report.centre'), text(place.centre))] : []),
    ...(place.sector !== undefined ? [pair(t('ready.report.sector'), text(place.sector))] : []),
    ...(place.project !== undefined ? [pair(t('ready.report.project'), text(place.project))] : []),
    ...(place.district !== undefined
      ? [pair(t('ready.report.district'), text(place.district))]
      : []),
    ...(place.state !== undefined ? [pair(t('ready.report.state'), text(place.state))] : []),
  ];
}

// One centre (the Anganwadi worker's report)

export function centreSheets(
  centre: CentreSummary,
  domains: readonly Domain[],
  txt: ReportText,
  today: IsoDate,
): Sheet[] {
  const { t } = txt;
  const total = domains.reduce((n, d) => n + d.competencies.length, 0);
  const overview: Row[] = [
    [bold(t('ready.report.details'))],
    pair(t('ready.report.reportDate'), day(today)),
    pair(t('ready.report.centre'), text(centre.name)),
    pair(t('ready.report.worker'), text(centre.worker)),
    ...placeRows(
      {
        sector: centre.sector,
        project: centre.project,
        district: centre.district,
        state: centre.state,
      },
      t,
    ),
    [],
    [bold(t('ready.report.atGlance'))],
    ...glanceRows(centre.tally, t),
    [],
    ...levelRows(centre.tally, txt),
    [],
    ...helpRows(centre.tally, domains, txt),
    [],
    ...domainRows(centre.tally, domains, txt),
  ];
  const children: Row[] = [
    header(
      t('ready.report.symbol'),
      t('ready.report.childName'),
      t('ready.report.gender'),
      t('ready.report.age'),
      t('ready.report.checkedOf', { total }),
      ...LEVELS.map((l) => txt.level(l)),
      t('ready.report.improved'),
      t('ready.report.declined'),
      t('ready.report.competenciesNeedingHelp'),
      t('ready.report.levelNow'),
      t('ready.report.levelFirst'),
      t('ready.tiles.schoolReady'),
      t('ready.report.needsHelp'),
      t('ready.report.lastAssessment'),
    ),
    ...centre.children.map((c) => [
      text(c.child.symbol),
      text(c.child.name),
      text(txt.gender(c.child.gender)),
      text(txt.age(c.child.dateOfBirth, today)),
      num(c.assessed),
      ...LEVELS.map((l) => num(c.levels[l])),
      num(c.improved.length),
      num(c.declined.length),
      num(c.help.length),
      text(txt.level(c.now)),
      text(txt.level(c.first)),
      text(yesNo(c.schoolReady, t)),
      text(requiredWord(c.help.length > 0, t)),
      day(c.lastDate),
    ]),
  ];
  return [
    { name: t('ready.report.sheet.overview'), rows: overview },
    { name: t('ready.report.sheet.children'), rows: children },
    {
      name: t('ready.report.sheet.assessment'),
      rows: [
        assessmentHeader(txt, true),
        ...centre.children.flatMap((c) => assessmentRows(c, txt, true)),
      ],
    },
    {
      name: t('ready.report.sheet.intervention'),
      rows: [
        interventionHeader(txt, true),
        ...centre.children.flatMap((c) => interventionRows(c, txt, true)),
      ],
    },
  ];
}

// An area (Supervisor, CDPO, DPO, State)

interface Column {
  label: string;
  cell: (g: Group) => Cell;
}

function centresNeedingHelp(g: Group): number {
  return g.centres.filter((c) => c.tally.needHelp > 0).length;
}

function staleCentres(g: Group, today: IsoDate): number {
  return g.centres.filter((c) => {
    const days = daysBetween(c.tally.lastDate, today);
    return days === null || days > STALE_DAYS;
  }).length;
}

function countOf(g: Group, level: 'district' | 'project' | 'sector'): number {
  const keys = new Set(
    g.centres.map((c) =>
      level === 'district'
        ? c.districtId
        : level === 'project'
          ? `${c.districtId}|${c.project.toLowerCase()}`
          : `${c.districtId}|${c.project.toLowerCase()}|${c.sector.toLowerCase()}`,
    ),
  );
  return keys.size;
}

function columns(txt: ReportText, today: IsoDate) {
  const { t } = txt;
  const col = (label: string, cell: (g: Group) => Cell): Column => ({ label, cell });
  return {
    name: (level: string) => col(t(`ready.unit.${level}`), (g) => text(g.name)),
    lead: (level: string) => col(t(`ready.lead.${level}`), (g) => text(g.lead)),
    district: col(t('ready.unit.district'), (g) => text(g.district)),
    project: col(t('ready.unit.project'), (g) => text(g.project)),
    sector: col(t('ready.unit.sector'), (g) => text(g.sector)),
    projects: col(t('ready.units.project'), (g) => num(countOf(g, 'project'))),
    sectors: col(t('ready.units.sector'), (g) => num(countOf(g, 'sector'))),
    centres: col(t('ready.units.center'), (g) => num(g.centres.length)),
    total: col(t('ready.tiles.total'), (g) => num(g.tally.children)),
    boys: col(t('ready.report.boys'), (g) => num(g.tally.boys)),
    girls: col(t('ready.report.girls'), (g) => num(g.tally.girls)),
    started: col(t('ready.tiles.started'), (g) => num(g.tally.started)),
    fully: col(t('ready.report.fully'), (g) => num(g.tally.fully)),
    levels: STANDINGS.map((s) => col(txt.level(s), (g) => num(g.tally.now[s]))),
    ready: col(t('ready.tiles.schoolReady'), (g) => num(g.tally.schoolReady)),
    readyShare: col(t('ready.report.schoolReadyShare'), (g) => pct(schoolReadyShare(g.tally))),
    help: col(t('ready.tiles.needHelp'), (g) => num(g.tally.needHelp)),
    helpShare: col(t('ready.report.needHelpShare'), (g) => pct(needHelpShare(g.tally))),
    helpCompetencies: col(t('ready.report.competenciesNeedingHelp'), (g) =>
      num(competenciesNeedingHelp(g.tally)),
    ),
    centresHelp: col(t('ready.report.centresNeedingHelp'), (g) => num(centresNeedingHelp(g))),
    stale: col(t('ready.report.staleCentres', { days: STALE_DAYS }), (g) =>
      num(staleCentres(g, today)),
    ),
    updated: col(t('ready.report.lastUpdated'), (g) => day(g.tally.lastDate)),
    days: col(t('ready.report.daysSince'), (g) => num(daysBetween(g.tally.lastDate, today))),
  };
}

function table(groups: readonly Group[], cols: Column[]): Row[] {
  return [header(...cols.map((c) => c.label)), ...groups.map((g) => cols.map((c) => c.cell(g)))];
}

export interface AreaReportInput {
  info: AreaInfo;
  /** The area's lead (the supervisor of a sector, …), if known. */
  lead: string;
  centres: readonly CentreSummary[];
  domains: readonly Domain[];
  leads: ReadonlyMap<string, string>;
  tally: Tally;
}

export function areaSheets(input: AreaReportInput, txt: ReportText, today: IsoDate): Sheet[] {
  const { t } = txt;
  const { info, domains, leads, centres } = input;
  const level = info.level;
  const group = (by: 'center' | 'sector' | 'project' | 'district') =>
    groupCentres(centres, by, domains, leads);
  // Centres listed under their district, project and sector, as in the sheets.
  const centreGroups = () =>
    group('center').sort(
      (a, b) =>
        a.district.localeCompare(b.district) ||
        a.project.localeCompare(b.project) ||
        a.sector.localeCompare(b.sector) ||
        a.name.localeCompare(b.name),
    );
  const whole: Group = {
    level: 'district',
    key: { districtId: null, project: null, sector: null, centreId: null },
    name: info.name,
    lead: input.lead,
    district: '',
    project: '',
    sector: '',
    centres: [...centres],
    children: centres.flatMap((c) => c.children),
    tally: input.tally,
  };
  const c = columns(txt, today);

  const counts: Row[] = [
    ...(level === 'state'
      ? [pair(t('ready.units.district'), num(countOf(whole, 'district')))]
      : []),
    ...(level === 'state' || level === 'district'
      ? [pair(t('ready.units.project'), num(countOf(whole, 'project')))]
      : []),
    ...(level !== 'sector' ? [pair(t('ready.units.sector'), num(countOf(whole, 'sector')))] : []),
    pair(t('ready.units.center'), num(centres.length)),
    pair(t('ready.report.centresNeedingHelp'), num(centresNeedingHelp(whole))),
    pair(t('ready.report.staleCentres', { days: STALE_DAYS }), num(staleCentres(whole, today))),
  ];
  const overview: Row[] = [
    [bold(t('ready.report.details'))],
    pair(t('ready.report.reportDate'), day(today)),
    ...(level === 'sector' ? [pair(t('ready.report.sector'), text(info.sector ?? info.name))] : []),
    ...(level === 'sector' ? [pair(t('ready.lead.sector'), text(input.lead))] : []),
    ...(level === 'sector' || level === 'project'
      ? [pair(t('ready.report.project'), text(info.project ?? ''))]
      : []),
    ...(level !== 'state'
      ? [pair(t('ready.report.district'), text(info.district?.name ?? ''))]
      : []),
    pair(t('ready.report.state'), text(info.state?.name ?? '')),
    [],
    [bold(t('ready.report.atGlance'))],
    ...counts,
    ...glanceRows(input.tally, t),
    [],
    ...levelRows(input.tally, txt),
    [],
    ...helpRows(input.tally, domains, txt),
    [],
    ...domainRows(input.tally, domains, txt),
  ];

  const sheets: Sheet[] = [{ name: t('ready.report.sheet.overview'), rows: overview }];
  const progress = [
    c.total,
    c.started,
    c.ready,
    c.readyShare,
    c.help,
    c.helpShare,
    c.updated,
    c.days,
  ];

  switch (level) {
    case 'sector': {
      const awcs = group('center');
      sheets.push({
        name: t('ready.report.sheet.centres'),
        rows: table(awcs, [
          c.name('center'),
          c.lead('center'),
          c.total,
          c.boys,
          c.girls,
          c.started,
          c.fully,
          ...c.levels,
          c.ready,
          c.readyShare,
          c.help,
          c.helpShare,
          c.helpCompetencies,
          c.updated,
          c.days,
        ]),
      });
      break;
    }
    case 'project': {
      const sectors = group('sector');
      sheets.push(
        {
          name: t('ready.report.sheet.sectorsChildren'),
          rows: table(sectors, [
            c.name('sector'),
            c.lead('sector'),
            c.centres,
            c.total,
            c.boys,
            c.girls,
            c.started,
            c.fully,
            c.updated,
            c.days,
          ]),
        },
        {
          name: t('ready.report.sheet.sectorsAssessment'),
          rows: table(sectors, [
            c.name('sector'),
            c.lead('sector'),
            c.total,
            ...c.levels,
            c.ready,
            c.readyShare,
          ]),
        },
        {
          name: t('ready.report.sheet.sectorsIntervention'),
          rows: table(sectors, [
            c.name('sector'),
            c.lead('sector'),
            c.centresHelp,
            c.stale,
            c.help,
            c.helpShare,
            c.helpCompetencies,
          ]),
        },
        {
          name: t('ready.report.sheet.centres'),
          rows: table(centreGroups(), [c.sector, c.name('center'), c.lead('center'), ...progress]),
        },
      );
      break;
    }
    case 'district':
      sheets.push(
        {
          name: t('ready.report.sheet.projects'),
          rows: table(group('project'), [
            c.name('project'),
            c.lead('project'),
            c.sectors,
            c.centres,
            ...progress,
          ]),
        },
        {
          name: t('ready.report.sheet.centres'),
          rows: table(centreGroups(), [
            c.project,
            c.sector,
            c.name('center'),
            c.lead('center'),
            ...progress,
          ]),
        },
      );
      break;
    case 'state':
      sheets.push(
        {
          name: t('ready.report.sheet.districts'),
          rows: table(group('district'), [
            c.name('district'),
            c.projects,
            c.sectors,
            c.centres,
            ...progress,
          ]),
        },
        {
          name: t('ready.report.sheet.projects'),
          rows: table(group('project'), [
            c.name('project'),
            c.district,
            c.lead('project'),
            c.sectors,
            c.centres,
            ...progress,
          ]),
        },
        {
          name: t('ready.report.sheet.centres'),
          rows: table(centreGroups(), [
            c.project,
            c.district,
            c.sector,
            c.name('center'),
            c.lead('center'),
            ...progress,
          ]),
        },
      );
      break;
  }

  // Children needing help, for supervisors to follow up by hand.
  if (level === 'sector') {
    sheets.push({
      name: t('ready.report.sheet.intervention'),
      rows: [
        header(
          t('ready.report.centre'),
          ...interventionHeader(txt, true).map((h) => String(h?.value ?? '')),
        ),
        ...centres.flatMap((centre) =>
          centre.children.flatMap((child) =>
            interventionRows(child, txt, true).map((row) => [text(centre.name), ...row]),
          ),
        ),
      ],
    });
  }
  return sheets;
}

/**
 * A file-name-safe version of a label. Letters of any script are kept with their marks, so
 * Assamese and Hindi names stay readable.
 */
export function fileSafe(label: string): string {
  return (
    label
      .normalize('NFKC')
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 60)
      .replace(/-+$/, '') || 'report'
  );
}

/** Writes the sheets to an .xlsx file (the library is only downloaded when needed). */
/** How wide a cell's content is, in characters. */
function cellWidth(cell: Cell): number {
  if (!cell || cell.value === undefined) return 0;
  if (cell.type === Date) return 11;
  if (cell.format === '0%') return 5;
  return String(cell.value).length;
}

/**
 * Fits each column to its content (within MIN_WIDTH and MAX_WIDTH) and wraps the text that is
 * longer, so nothing is cut off or spills into the next column. Exported for the tests.
 */
export function layOut(rows: Row[]): { rows: Row[]; columns: { width: number }[] } {
  const count = Math.max(0, ...rows.map((row) => row.length));
  const widths = Array.from({ length: count }, (_, i) =>
    Math.min(
      MAX_WIDTH,
      Math.max(
        MIN_WIDTH,
        ...rows.map((row) => {
          const cell = row[i];
          const width = cellWidth(cell ?? null);
          return (
            (cell?.backgroundColor === HEADER_FILL ? Math.min(width, HEADER_WIDTH) : width) + 2
          );
        }),
      ),
    ),
  );
  return {
    rows: rows.map((row) =>
      row.map((cell, i) =>
        cell && !cell.wrap && cellWidth(cell) + 2 > widths[i] ? { ...cell, wrap: true } : cell,
      ),
    ),
    columns: widths.map((width) => ({ width })),
  };
}

export async function downloadSheets(
  sheets: Sheet[],
  label: string,
  today: IsoDate,
): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file');
  // Excel allows at most 31 characters in a sheet name, none of : \ / ? * [ ], and no repeats.
  const used = new Set<string>();
  const names = sheets.map((sheet) => {
    let name = sheet.name.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31);
    for (let i = 2; used.has(name); i++) name = `${name.slice(0, 28)} ${i}`;
    used.add(name);
    return name;
  });
  const laidOut = sheets.map((sheet) => layOut(sheet.rows));
  await writeXlsxFile(laidOut.map((sheet) => sheet.rows) as never, {
    sheets: names,
    columns: laidOut.map((sheet) => sheet.columns) as never,
    // No frozen header row: write-excel-file can only freeze rows in every sheet at once, and
    // then marks every sheet as selected, so Excel opens them grouped and typing in one sheet
    // (the Intervention sheets are filled in by hand) would change them all.
    fileName: `ready-report-${fileSafe(label)}-${today}.xlsx`,
  });
}
