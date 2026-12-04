import { SESSION_NUMBERS } from '@core/models/assessment';
import type { Competency, Domain } from '@core/models/competency';
import type { AreaInfo, UnitLevel } from '@core/models/dashboard';
import { LEVELS, type Level } from '@core/models/level';
import { type IsoDate, ageOn, formatAgeCompact } from '@core/util/dates';

import type { AreaView, LevelShares } from './model/area-model';
import { type CenterIndex, type CenterView, childLevels } from './model/center-model';
import { type StandingCounts, percent } from './model/levels';
import type { SessionSelection } from './model/sessions';
import type { ShareLevel } from './parts/level-share';

type Cell = {
  value?: string | number;
  fontWeight?: 'bold';
  type?: StringConstructor | NumberConstructor;
} | null;

export interface Sheet {
  name: string;
  rows: Cell[][];
}

export interface ExportText {
  /** Translates a key (with params) in the current language. */
  t: (key: string, params?: Record<string, unknown>) => string;
  competencyName: (competency: Competency) => string;
  domainName: (domain: Domain) => string;
  formatDate: (iso: IsoDate | null) => string;
}

/** Control characters make the file unreadable for Excel; tabs and line breaks are fine. */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const clean = (value: string) => value.replace(CONTROL_CHARS, '');

const bold = (value: string | number): Cell => ({
  value: typeof value === 'string' ? clean(value) : value,
  fontWeight: 'bold',
});
const text = (value: string | null | undefined): Cell => ({
  value: clean(value ?? ''),
  type: String,
});
const num = (value: number | null | undefined): Cell =>
  value === null || value === undefined ? null : { value, type: Number };
/** A share (0–1) as the whole percent shown on screen. */
const pct = (value: number | null | undefined): Cell =>
  value === null || value === undefined ? null : { value: percent(value, 1), type: Number };

/**
 * A file-name-safe version of a label. Letters of any script are kept with their marks
 * (Devanagari vowel signs are marks), so "शिवाजी नगर" stays readable.
 */
export function fileSafe(label: string): string {
  return (
    label
      .normalize('NFKC')
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 60)
      .replace(/-+$/, '') || 'centre'
  );
}

/** "Session 1, Session 2", the sessions the export shows. */
function sessionsLabel(chosen: SessionSelection, t: ExportText['t']): string {
  return chosen.sessions.map((n) => t('assessment.sessionN', { n })).join(', ');
}

function levelHeaders(t: ExportText['t']): Cell[] {
  return [
    ...LEVELS.map((level) => bold(t(`levels.${level}.label`))),
    bold(t('dashboard.otherResult')),
    bold(t('dashboard.notAssessed')),
  ];
}

function levelCells(counts: StandingCounts): Cell[] {
  return [...LEVELS.map((level) => num(counts[level])), num(counts.other), num(counts.none)];
}

// One centre

export interface CenterExportInput {
  index: CenterIndex;
  view: CenterView;
  today: IsoDate;
}

export function centerSheets(input: CenterExportInput, txt: ExportText): Sheet[] {
  const { t } = txt;
  const { index, view } = input;
  const { chosen, glance } = view;
  const levelLabel = (level: Level | null) => (level ? t(`levels.${level}.label`) : '');

  const summary: Cell[][] = [
    [bold(t('dashboard.export.title'))],
    [text(t('dashboard.export.generated')), text(txt.formatDate(input.today))],
    [text(t('dashboard.export.center')), text(index.data.center.name)],
    [text(t('dashboard.sessions.label')), text(sessionsLabel(chosen, t))],
    [],
    [text(t('dashboard.stats.children')), num(glance.children)],
    [text(t('dashboard.boys')), num(glance.boys)],
    [text(t('dashboard.girls')), num(glance.girls)],
    [text(t('dashboard.export.fullyAssessed', { n: chosen.to })), num(glance.complete)],
    [text(t('dashboard.export.partlyAssessed', { n: chosen.to })), num(glance.partial)],
    [text(t('dashboard.export.notAssessed', { n: chosen.to })), num(glance.notStarted)],
    ...(glance.progress
      ? [
          [text(t('dashboard.export.averageImproved')), num(glance.progress.up)],
          [text(t('dashboard.export.averageSame')), num(glance.progress.same)],
          [text(t('dashboard.export.averageDeclined')), num(glance.progress.down)],
          [text(t('dashboard.export.averageNotBoth')), num(glance.progress.none)],
        ]
      : []),
    [text(t('dashboard.stats.needHelp')), num(glance.needHelp)],
    [],
    [
      bold(t('dashboard.table.domain')),
      bold(t('dashboard.table.competency')),
      bold(t('dashboard.table.session')),
      ...levelHeaders(t),
      bold(t('dashboard.export.improved')),
      bold(t('dashboard.export.same')),
      bold(t('dashboard.export.declined')),
    ],
    // One row per chosen session; the change (first to last) on the last one.
    ...view.domains.flatMap((domain) =>
      domain.skills.flatMap((skill) =>
        skill.bars.map((bar, i) => {
          const change = i === skill.bars.length - 1 ? skill.change : null;
          return [
            text(txt.domainName(domain.domain)),
            text(txt.competencyName(skill.competency)),
            text(t('assessment.sessionN', { n: bar.session })),
            ...levelCells(bar.counts),
            num(change?.up),
            num(change?.same),
            num(change?.down),
          ];
        }),
      ),
    ),
  ];

  const children: Cell[][] = [
    [
      bold(t('dashboard.export.childName')),
      bold(t('childForm.gender')),
      bold(t('childForm.dateOfBirth')),
      bold(t('dashboard.export.age')),
      bold(t('dashboard.export.skillsAssessed', { n: chosen.to })),
      // Skills at each level in every chosen session, then how many went up, stayed, went down.
      ...chosen.sessions.flatMap((n) =>
        LEVELS.map((level) =>
          bold(t('dashboard.export.skillsAt', { level: t(`levels.${level}.label`), n })),
        ),
      ),
      ...(chosen.from !== null
        ? [
            bold(t('dashboard.export.skillsImproved')),
            bold(t('dashboard.export.skillsSame')),
            bold(t('dashboard.export.skillsDeclined')),
          ]
        : []),
      bold(t('dashboard.export.needsHelpIn')),
    ],
    ...view.children.map((row) => {
      const age = row.child.dateOfBirth ? ageOn(row.child.dateOfBirth, input.today) : null;
      return [
        text(row.child.name),
        text(row.child.gender ?? ''),
        text(txt.formatDate(row.child.dateOfBirth)),
        text(age ? formatAgeCompact(age) : ''),
        text(`${row.assessed}/${row.total}`),
        ...chosen.sessions.flatMap((n) => {
          const counts = childLevels(index, row.child.id, n);
          return LEVELS.map((level) => num(counts[level]));
        }),
        ...(chosen.from !== null
          ? [num(row.changes?.up), num(row.changes?.same), num(row.changes?.down)]
          : []),
        num(row.needHelp),
      ];
    }),
  ];

  const results: Cell[][] = [
    [
      bold(t('dashboard.export.childName')),
      bold(t('dashboard.table.competency')),
      bold(t('dashboard.table.domain')),
      ...SESSION_NUMBERS.flatMap((n) => [
        bold(t('assessment.sessionN', { n })),
        bold(`${t('assessment.sessionN', { n })}: ${t('dashboard.export.date')}`),
      ]),
    ],
    ...index.children.flatMap((child) =>
      index.competencies
        .map(({ competency, domain }) => ({
          competency,
          domain,
          sessions: SESSION_NUMBERS.map((n) => index.result(child.id, competency.id, n)),
        }))
        .filter((row) => row.sessions.some(Boolean))
        .map((row) => [
          text(child.name),
          text(txt.competencyName(row.competency)),
          text(txt.domainName(row.domain)),
          ...row.sessions.flatMap((result) => [
            text(
              result ? (result.level ? levelLabel(result.level) : t('dashboard.otherResult')) : '',
            ),
            text(result ? txt.formatDate(result.date) : ''),
          ]),
        ]),
    ),
  ];

  const help: Cell[][] = [
    [
      bold(t('dashboard.export.childName')),
      bold(t('dashboard.table.competency')),
      bold(t('dashboard.table.domain')),
      bold(t('dashboard.export.reason')),
      ...(chosen.from !== null ? [bold(t('assessment.sessionN', { n: chosen.from }))] : []),
      bold(t('assessment.sessionN', { n: chosen.to })),
    ],
    ...view.support.flatMap(({ child, items }) =>
      items.map((item) => [
        text(child.name),
        text(txt.competencyName(item.competency)),
        text(txt.domainName(item.domain)),
        text(t(`dashboard.help.reason.${item.reason}`)),
        ...(chosen.from !== null ? [text(levelLabel(item.from))] : []),
        text(levelLabel(item.to)),
      ]),
    ),
  ];

  return [
    { name: t('dashboard.export.sheetSummary'), rows: summary },
    { name: t('dashboard.export.sheetChildren'), rows: children },
    { name: t('dashboard.export.sheetAssessments'), rows: results },
    { name: t('dashboard.export.sheetHelp'), rows: help },
  ];
}

// An area and its units

const SHARE_LEVELS: readonly ShareLevel[] = ['beginning', 'schoolReady'];

export interface AreaExportInput {
  area: AreaInfo;
  unitLevel: UnitLevel;
  view: AreaView;
  domains: readonly Domain[];
  today: IsoDate;
}

export function areaSheets(input: AreaExportInput, txt: ExportText): Sheet[] {
  const { t } = txt;
  const { view } = input;
  const { chosen, totals } = view;
  const competencies = input.domains.flatMap((domain) => domain.competencies);

  // The shares at Beginning, then at School Ready, in the first chosen session (with two or
  // more) and the last: as headers, as cells of a row, and as rows of the summary.
  const compared = chosen.from === null ? [chosen.to] : [chosen.from, chosen.to];
  const shareLabel = (level: ShareLevel, n: number) =>
    t('dashboard.export.shareIn', { n, level: t(`levels.${level}.label`) });
  const shareOf = (shares: LevelShares, level: ShareLevel, n: number) =>
    n === chosen.to ? shares[level].to : shares[level].from;
  const shareHeaders = (): Cell[] =>
    SHARE_LEVELS.flatMap((level) => compared.map((n) => bold(shareLabel(level, n))));
  const shareCells = (shares: LevelShares): Cell[] =>
    SHARE_LEVELS.flatMap((level) => compared.map((n) => pct(shareOf(shares, level, n))));
  const shareRows = (shares: LevelShares): Cell[][] =>
    SHARE_LEVELS.flatMap((level) =>
      compared.map((n) => [text(shareLabel(level, n)), pct(shareOf(shares, level, n))]),
    );

  const summary: Cell[][] = [
    [bold(t('dashboard.export.areaTitle'))],
    [text(t('dashboard.export.generated')), text(txt.formatDate(input.today))],
    [text(t(`dashboard.area.level.${input.area.level}`)), text(input.area.name)],
    [text(t('dashboard.sessions.label')), text(sessionsLabel(chosen, t))],
    [],
    [text(t(`dashboard.area.units.${input.unitLevel}`)), num(totals.units)],
    ...(input.unitLevel !== 'center'
      ? [[text(t('dashboard.area.units.center')), num(totals.centers)]]
      : []),
    [text(t('dashboard.stats.children')), num(totals.children)],
    [text(t('dashboard.export.childrenAssessed', { n: chosen.to })), num(totals.coverage.assessed)],
    [text(t('dashboard.export.fullyAssessed', { n: chosen.to })), num(totals.coverage.complete)],
    ...shareRows(totals),
    [text(t('dashboard.export.needSupport')), num(view.needSupport.length)],
    [],
    [bold(t('dashboard.table.domain')), ...shareHeaders(), ...levelHeaders(t)],
    ...view.domains.map((domain) => [
      text(txt.domainName(domain.domain)),
      ...shareCells(domain),
      ...levelCells(domain.bars.to),
    ]),
    [],
    [
      bold(t('dashboard.export.session')),
      bold(t('dashboard.export.childrenAssessedShort')),
      bold(t('dashboard.export.fullyAssessedShort')),
      bold(t('dashboard.export.beginning')),
      bold(t('dashboard.export.schoolReady')),
    ],
    ...view.trends.map((row) => [
      text(t('assessment.sessionN', { n: row.session })),
      num(row.assessed),
      num(row.complete),
      pct(row.beginning),
      pct(row.schoolReady),
    ]),
  ];

  const units: Cell[][] = [
    [
      bold(t(`dashboard.area.unit.${input.unitLevel}`)),
      bold(t('dashboard.export.lead')),
      ...(input.unitLevel !== 'center' ? [bold(t('dashboard.area.units.center'))] : []),
      bold(t('dashboard.stats.children')),
      bold(t('dashboard.export.childrenAssessed', { n: chosen.to })),
      bold(t('dashboard.export.fullyAssessed', { n: chosen.to })),
      ...shareHeaders(),
      ...(view.totals.change
        ? [
            bold(t('dashboard.export.improved')),
            bold(t('dashboard.export.same')),
            bold(t('dashboard.export.declined')),
          ]
        : []),
      bold(t('dashboard.export.needsSupport')),
      bold(t('dashboard.export.supportIn')),
    ],
    ...view.units.map((unit) => [
      text(unit.unit.name),
      text(unit.unit.lead),
      ...(input.unitLevel !== 'center' ? [num(unit.unit.centers)] : []),
      num(unit.unit.children),
      num(unit.coverage.assessed),
      num(unit.coverage.complete),
      ...shareCells(unit),
      ...(view.totals.change
        ? [num(unit.change?.up), num(unit.change?.same), num(unit.change?.down)]
        : []),
      text(unit.needsSupport ? t('dashboard.export.yes') : ''),
      text(unit.gaps.map((gap) => txt.competencyName(gap.competency)).join(', ')),
    ]),
  ];

  const skills: Cell[][] = [
    [
      bold(t(`dashboard.area.unit.${input.unitLevel}`)),
      ...competencies.map((c) => bold(txt.competencyName(c))),
    ],
    ...view.units.map((unit) => [
      text(unit.unit.name),
      ...competencies.map((c) => pct(unit.skills.get(c.id)?.beginning.to)),
    ]),
  ];

  return [
    { name: t('dashboard.export.sheetSummary'), rows: summary },
    { name: t(`dashboard.area.units.${input.unitLevel}`), rows: units },
    { name: t('dashboard.export.sheetSkillsBeginning', { n: chosen.to }), rows: skills },
  ];
}

/** Writes the sheets to an .xlsx file (the library is only downloaded when needed). */
export async function downloadSheets(
  sheets: Sheet[],
  label: string,
  today: IsoDate,
): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file');
  // Excel allows at most 31 characters in a sheet name, and no : \ / ? * [ ].
  const names = sheets.map((sheet) => sheet.name.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31));
  await writeXlsxFile(sheets.map((sheet) => sheet.rows) as never, {
    sheets: names,
    fileName: `srt-dashboard-${fileSafe(label)}-${today}.xlsx`,
  });
}
