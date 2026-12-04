// Writes every text of the app, in English, to a spreadsheet for translators: one row per
// text with the English, a column per language, where it appears, what to keep (placeholders,
// line breaks, singular and plural) and its key. A language the app already has (Hindi) comes
// filled in with the app's current text, to check and correct; a new one (Assamese) is empty.
// Usage: node scripts/translation-sheet.mjs [Languages] [output.xlsx]
//   e.g. node scripts/translation-sheet.mjs Hindi,Assamese docs/translations/translations-hindi-assamese.xlsx
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import JSZip from 'jszip'; // the zip library write-excel-file itself uses
import writeXlsxFile from 'write-excel-file/node';

const root = fileURLToPath(new URL('..', import.meta.url));

/** The translation file of each language: src/i18n/<code>.json. */
const CODES = { Hindi: 'hi', Assamese: 'as' };

function flatten(tree, prefix = '', out = new Map()) {
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object') flatten(value, path, out);
    else out.set(path, String(value));
  }
  return out;
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

const languages = (process.argv[2] ?? 'Hindi,Assamese')
  .split(',')
  .map((name) => name.trim())
  .filter(Boolean)
  .map((name) => {
    const file = CODES[name] && join(root, `src/i18n/${CODES[name]}.json`);
    // The app's current texts in this language, if it has them.
    return { name, current: file && existsSync(file) ? flatten(readJson(file)) : null };
  });
const output = resolve(
  process.argv[3] ??
    join(
      root,
      `docs/translations/translations-${languages.map((l) => l.name.toLowerCase()).join('-')}.xlsx`,
    ),
);
const en = flatten(readJson(join(root, 'src/i18n/en.json')));

/** Where each group of texts appears, for the translators. */
const AREAS = {
  app: 'App name',
  nav: 'Menus',
  language: 'Language menu',
  roles: 'User roles',
  common: 'Buttons and common words',
  logout: 'Signing out',
  unsaved: 'Unsaved changes',
  network: 'Connection messages',
  errors: 'Error messages',
  validation: 'Form messages',
  paginator: 'Page numbers under lists',
  age: 'Age',
  home: 'Home page',
  login: 'Sign-in page',
  unauthorized: 'No access page',
  notFound: 'Page not found',
  levels: 'Levels',
  units: 'Units',
  competencies: 'School Readiness – Domains',
  domainPage: 'Domain page',
  competencyDetail: 'Competency page',
  assessment: 'Assessment',
  children: 'Children list',
  childForm: 'Child form',
  dashboard: 'Dashboard',
  location: 'Locations',
  officials: 'Officials',
  admin: 'Administration',
};

/** The domains and competencies, by the kind of text (catalog.domains.<slug>.name, …). */
const CATALOG = {
  'domains.name': 'Domain names',
  'domains.short': 'Domain names, short (dashboards)',
  'domains.wheel': 'Home page wheel',
  'competencies.name': 'Competency names',
  'competencies.wheel': 'Home page wheel',
  'competencies.description': 'Competency page',
  'competencies.levels': 'Competency levels: what each looks like',
};

function where(key) {
  const [group, kind, , part] = key.split('.');
  return group === 'catalog' ? (CATALOG[`${kind}.${part}`] ?? '') : (AREAS[group] ?? '');
}

function notes(key, text) {
  const out = [];
  const placeholders = [...new Set(text.match(/\{\{\s*\w+\s*\}\}/g) ?? [])];
  if (!text.replace(/\{\{\s*\w+\s*\}\}/g, '').match(/\p{L}/u)) {
    out.push('Nothing to translate: keep it as it is.');
  } else if (placeholders.length) {
    out.push(`Keep ${placeholders.join(', ')} as it is: the app puts a value there.`);
  }
  if (text.includes('\n')) out.push('Keep the line break.');
  if (key.endsWith('.one')) out.push('Used for exactly 1.');
  if (key.endsWith('.other')) out.push('Used for any other number.');
  if (/^catalog\..*\.wheel$/.test(key)) out.push('Short label on the wheel: keep it short.');
  if (/^catalog\.domains\..*\.short$/.test(key)) out.push('Short name on phones: keep it short.');
  for (const { name, current } of languages) {
    if (current && !current.get(key)) out.push(`No ${name} yet: please write it.`);
  }
  return out.join(' ');
}

const header = (value) => ({
  value,
  fontWeight: 'bold',
  backgroundColor: '#FDE8E3',
  alignVertical: 'center',
  wrap: true,
});
const cell = (value, style = {}) => ({
  value,
  type: String,
  wrap: true,
  alignVertical: 'top',
  ...style,
});
/** The columns to write in: tinted, so they stand out. */
const answer = (value) => cell(value, { backgroundColor: '#FFFBEA' });

const rows = [...en];
const letter = (index) => String.fromCharCode(65 + index);
const whereColumn = letter(1 + languages.length);
const notesColumn = letter(2 + languages.length);
const keyColumn = letter(3 + languages.length);

const texts = [
  [
    header('English'),
    ...languages.map(({ name, current }) =>
      header(current ? `${name} (check and correct)` : `${name} (write here)`),
    ),
    header('Where'),
    header('Notes'),
    header('Key (do not change)'),
  ],
  ...rows.map(([key, text]) => [
    cell(text),
    ...languages.map(({ current }) => answer(current?.get(key) ?? '')),
    cell(where(key)),
    cell(notes(key, text)),
    cell(key, { color: '#6B7280' }),
  ]),
];

const names = languages.map((l) => l.name);
const languageList =
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
const steps = [
  'The "Texts" sheet has every text of the app, one per row, in English in column A.',
  ...languages.map(({ name, current }, i) =>
    current
      ? `Column ${letter(1 + i)} already has the ${name} the app shows today. Please read every row and correct it where it is wrong or unclear; leave it as it is where it is right.`
      : `Column ${letter(1 + i)} is empty: write the ${name} next to the English.`,
  ),
  'The app is used by Anganwadi workers, about children aged 2 to 6: use simple, everyday words, and say "children", never "students".',
  'Keep anything in double curly brackets, like {{count}} or {{name}}, exactly as it is. The app replaces it with a number or a name. You may move it within the sentence.',
  'Keep labels of buttons, tabs and menus about as short as the English: phones have little room for them.',
  'Keep line breaks where the English has one (for example, short labels on the wheel). In Excel, Alt+Enter starts a new line inside a cell.',
  'Rows ending in ".one" are used for exactly 1, and rows ending in ".other" for any other number (for example "1 child" and "5 children").',
  `Column ${whereColumn} says where the text appears in the app; column ${notesColumn} has notes for that row.`,
  `Do not change column ${keyColumn} (the key): the app finds each text by it.`,
];
const readMe = [
  [
    {
      value: `School Ready Children: texts to translate into ${languageList}`,
      fontWeight: 'bold',
      fontSize: 14,
    },
  ],
  [],
  ...steps.map((step, i) => [cell(`${i + 1}. ${step}`)]),
  [],
  [cell(`${rows.length} texts in total.`)],
];

const workbook = await writeXlsxFile([readMe, texts], {
  sheets: ['How to fill', 'Texts'],
  columns: [
    [{ width: 110 }],
    [
      { width: 50 },
      ...languages.map(() => ({ width: 50 })),
      { width: 24 },
      { width: 40 },
      { width: 40 },
    ],
  ],
  // The header row and the English stay in view while scrolling.
  stickyRowsCount: 1,
  stickyColumnsCount: 1,
  buffer: true,
});

/**
 * The library freezes the panes and selects every sheet, so Excel would open both sheets
 * grouped: typing in one would type in the other too. Only the instructions are selected (they
 * open first), and only the texts keep the frozen header and English column.
 */
async function selectInstructions(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const edit = async (path, change) => zip.file(path, change(await zip.file(path).async('string')));
  await edit('xl/worksheets/sheet1.xml', (xml) =>
    xml.replace(
      /<sheetViews>.*?<\/sheetViews>/s,
      '<sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews>',
    ),
  );
  await edit('xl/worksheets/sheet2.xml', (xml) => xml.replace(' tabSelected="1"', ''));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, await selectInstructions(workbook));
console.log(`Wrote ${rows.length} texts in ${languageList} to ${output}`);
