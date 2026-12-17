# School Ready Children

The web app for the School Readiness Tool. Anganwadi workers record how the children of their centre (aged 2–6) are
doing on 17 competencies in 6 domains, four sessions each, and follow their centre's progress on
a dashboard. Admins manage users and Anganwadi centres. The app is built for phones first and
works in English, Hindi and Assamese (see [Translations](#translations)).

Built with Angular 21 (standalone components, signals, zoneless), Angular Material 3 and
Transloco.

## Quick start

You need Node.js 20.19+, 22.12+ or 24+, and npm.

```bash
npm ci
cp src/environments/environment.example.ts src/environments/environment.ts
cp src/environments/environment.example.ts src/environments/environment.prod.ts   # set production: true and the live apiUrl
npm start              # http://localhost:4200, against the API in src/environments/environment.ts
```

The two environment files are not in git (see `.gitignore`); `environment.example.ts` is the
template.

The app talks to the Laravel API (`../src-backend`). Sign in with an account that exists on
that server; the local backend (`../local-dev`, see [Test data](#test-data-for-the-dashboards))
has test accounts for every role. Development builds use `src/environments/environment.ts` (by default the local backend,
`http://localhost:8000/api`; the live server's address is in the same file, commented out),
production builds `environment.prod.ts` (`https://ready.unilearn.org.in/sribackend/api`).

## Scripts

| Command                                   | What it does                                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| `npm start`                               | Dev server against the API in `environment.ts`                                                |
| `npm run build`                           | Production build into `dist/sri/browser`                                                      |
| `npm test`                                | Translation-key check, then the unit tests (Vitest)                                           |
| `npm run test:watch`                      | Unit tests in watch mode                                                                      |
| `npm run lint`                            | ESLint for TypeScript and templates                                                           |
| `npm run format` / `npm run format:check` | Prettier                                                                                      |
| `npm run i18n:check`                      | Fails if the code uses a translation key that isn't in `en.json`                              |
| `npm run i18n:sheet`                      | Writes every text to `docs/translations/translations-hindi-assamese.xlsx` for the translators |

## Who sees what

| Role                      | Screens                                                                   |
| ------------------------- | ------------------------------------------------------------------------- |
| Anganwadi worker          | Home page, domains and assessments, their children, the centre dashboard  |
| Admin                     | Overview, users, centres and children, any centre's dashboard             |
| Supervisor                | Their sector's dashboard, and the children of the centres in their sector |
| CDPO, DPO, State official | Their project's, district's or state's dashboard                          |

Workers land on the home page after signing in, admins on their overview and officials on their
dashboard. A page opened before signing in (for example a competency tapped
on the wheel) opens after sign-in when the user's role may see it, and their home page otherwise.

Roles, navigation and home pages are configured in one place: `src/app/core/auth/roles.ts`.
Which centres each user may see is decided in `src/app/core/auth/access.ts`: everything for
admins, their own centre for workers (nothing if their account has no centre), and the centres
in their area for supervisors. The API currently returns every centre's children, so the app
filters them; the server must enforce the same rules (see `docs/SECURITY.md`).

## The home page

The client-approved text and the readiness wheel, nothing else. The domains fill the wheel. On
wider screens, while the pointer rests on a domain (or it has keyboard focus) the domains draw in
and its competencies fan out around it, one after another. On phones, tapping a domain shows its
competencies all around it, and tapping the centre goes back. The wheel shows it can be used
without any instructions: on first view the domains turn in one by one, and until the wheel is
first pointed at, tapped or focused, each domain in turn lifts a little (three rounds, then it
stops). None of this moves for people who ask their device for reduced motion.
Tapping a competency opens it; visitors log in first. The wheel uses the original app's labels:
the full domain names and its short competency names (`catalog.*.wheel` in the translation
files).

## The dashboards

Every dashboard loads with one request and is laid out for a phone, to need as little scrolling
as possible: a short header, a **Sessions** dropdown, one strip of key numbers, and tabs that
stay at the top while scrolling. Levels keep their colours everywhere and are named in the
legend and to screen readers. Levels are never numbers: every number is a count of children (or,
for a domain or several skills, the average per skill, in whole children) or a share of results.
Each dashboard downloads as Excel (the icon by the title).

**Sessions.** Pick one or more; the dashboard shows each chosen session and compares the first
with the last (S1 · S2 · S3 shows all three and the change S1 → S3). It opens on every session
that at least half the children have been assessed in; a session still under way is marked "in
progress", and one with no results can't be picked. The choice is kept in the address
(`?sessions=1,3`), also while drilling down.

**Anganwadi worker** (`/dashboard`; admins choose a centre first). Written for workers who don't
read much: few words, pictures of the skills, and a number that can be tapped goes to the list
behind it.

- **Key numbers**: children; how many are fully assessed in the last chosen session (and how
  many partly); how many got better since the first; how many need help.
- **Overview**: per chosen session, the children at each level on average per skill (the
  children at a level in all skills ÷ the number of skills); how many got better, stayed or
  went lower, on average per skill, and how many weren't assessed in both; then each domain
  (tapping one shows its skills, with the children at each level in each session). Each card
  adds up to the centre's children: the averages are rounded so that none is lost or added.
- **Children**: the children who need help (at Beginning in several skills, or a level went
  down), everyone, or those still to assess, with how many of each child's skills are at each
  level and how many went up or down. A child opens their report: the same per session, the
  skills to work on, what is still to assess (with a link to assess it), and every skill session
  by session.
- **Skills**: the skills where children need help, most children first; one opens who needs it,
  to plan a group activity.

**Supervisor, CDPO, DPO and state official** (`/supervisor`, `/cdpo`, `/dpo`, `/state`). The same
dashboard at their level: a sector's centres, a project's sectors, a district's projects, a
state's districts. It shows which centres (or sectors) are not going well and need support,
mentoring or a follow-up, and in which skills. Tapping a unit opens the level below, down to
one centre (the worker's view) and one child; where they are is in the address, so Back and
shared links work.

- **Key numbers**: units, children, share assessed, share of results at Beginning (and its
  change), and how many units need support.
- **Centres** (Sectors, Projects, Districts): the units that need support, or all of them, with
  their shares at Beginning and at School Ready, the skills they're behind in and how many
  children were assessed.
  Sortable.
- **Progress**: the skills with the most results at Beginning, assessment trends session by
  session, and the skill gaps of every unit by domain or by skill (shaded by the share at
  Beginning).

Each screen loads with one request to the backend: `GET /dashboard/center/{id}` or
`GET /dashboard/area` (`docs/DASHBOARD-API.md`). On a server that doesn't have them yet, the
worker's dashboard falls back to the older endpoints, and the officials' dashboards say their
reports aren't available yet.

The READY rules (who needs help, when a child is School Ready, top and needing-attention
units) are in `features/dashboard/ready/rules.ts` with tests, and listed in
`docs/DASHBOARD-API.md`. New texts are made with `node scripts/ready-texts.mjs`, which also
writes `docs/translations/ready-dashboards-to-verify.xlsx` for checking the Assamese and Hindi.

### Test data for the dashboards

To try every dashboard with data, run the backend locally (`../local-dev/docker-compose.yml`),
load the real data (`../src-backend/srcdatabase.sql`, a copy of the live database) and add the
test data next to it:

```bash
docker exec -i srt-local-db-1 mariadb -uroot -psrt-local-root backend < ../src-backend/srcdatabase.sql
docker restart srt-local-api-1
MSYS_NO_PATHCONV=1 docker exec srt-local-api-1 php /local-dev/seed-demo-data.php
```

(The restart adds the local test accounts; `MSYS_NO_PATHCONV=1` only matters in Git Bash on
Windows.) The real centres, children and results stay as they are. The seed adds made-up areas
in Kamrup Metropolitan and Kamrup: 3 projects, 9 sectors, 51 centres, about 900 children with
1–4 sessions of assessments, and an account for every role, plus accounts for the real areas.
It makes the same data every time, can be run again, and never changes existing rows. Every
account uses the password in `LocalDevSeeder` (`src-backend`):

| Role             | Accounts                                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anganwadi worker | `aww@local.test`, and `aww.<centre code>@local.test` for every centre (for example `aww.loc-belt-01@local.test`)                                                          |
| Supervisor       | `supervisor@local.test` (Local Test Sector), `supervisor.<sector>@local.test` (for example `supervisor.beltola@local.test`)                                               |
| CDPO             | `cdpo@local.test` (Local Test Project), `cdpo.chandrapur@local.test`, `cdpo.rangia@local.test`                                                                            |
| DPO              | `dpo@local.test` (Kamrup Metropolitan), `dpo.kamrup@local.test`                                                                                                           |
| Real areas       | `supervisor.panjabari@`, `supervisor.karchia@`, `supervisor.moirabari@`, `cdpo.dispur-khanapara@`, `cdpo.dimoria@`, `cdpo.moirabari@`, `dpo.morigaon@` (all `local.test`) |
| State official   | `state@local.test`                                                                                                                                                        |
| Admin            | `admin@local.test`                                                                                                                                                        |

Besides ordinary data, it holds the cases the dashboards have to handle:

- **`aww@local.test`** (Local Test Centre 1): sessions 1–3 complete and session 4 just begun
  (shown as "in progress"), and children who stay at Beginning (Ritika Das), go down (Kabir
  Ahmed), are School Ready (Meghna Baruah), joined after session 2 (Arnav Kalita), missed
  session 2 (Pooja Saikia), aren't assessed yet (Dev Nath), are partly assessed with old
  spellings and an "Absent" note (Simran Hussain), jump from Beginning to School Ready (Rohan
  Bora), or are strong in some domains and weak in another (Ishita Deka).
- **`supervisor@local.test`** (Local Test Sector): a new centre with no children (Nalapara), one
  where nobody is assessed yet (Ambari), one with three children (Kumarpara), and a struggling
  one going down in two skills (Paltan Bazar).
- **`cdpo@local.test`** (Local Test Project): a strong centre whose sector is typed `beltola `
  (counted under Beltola), and a sector with no supervisor that has only done session 1
  (Jorabat).
- **`state@local.test`**: every district of Assam, most with no centres yet; Morigaon and parts
  of Kamrup Metropolitan with the real data.

The real data has its own cases: old spellings ("Beginner", "PSR"), centres with no results,
and sectors with one centre (Morigaon).

Don't run the backend's tests (`php artisan test`) with an older `phpunit.xml`: inside the
container they would otherwise use (and empty) the local database. The current one forces
in-memory SQLite.

## Project structure

```text
src/
  app/
    core/          app-wide services: API clients, sign-in and session, translations, the
                   domain/competency catalogue, activity videos, errors, loading, offline
    shared/        form validators and helpers, pipes, small UI components
    layout/        language switcher, account menu
    features/
      public/        home page with the readiness wheel, login, not found, unauthorized
      competencies/  competency list and details, the assessment flow
      children/      the children list and form
      dashboard/     the role dashboards: center/ (worker), area/ (supervisor and officials),
                     model/ (all the rules, tested), parts/, Excel export
      admin/         overview, users, centres
    app.ts, app.routes.ts, app.config.ts
  i18n/            en.json, hi.json, as.json, and a test that keeps them in sync
  styles/          design tokens (colours, type, spacing), Material theme, base styles
  environments/    API address for each build (environment.ts / .prod.ts, made from environment.example.ts)
  testing/         helpers for the unit tests
public/assets/     images, and the activity videos with their posters (videos/SRC Videos/)
docs/              DASHBOARD-API.md, AUDIT.md, CODE-REVIEW.md, SECURITY.md, DEPLOYMENT.md,
                   translations/
scripts/           check-translations.mjs, translation-sheet.mjs
```

## Translations

All text is in `src/i18n/en.json`, `src/i18n/hi.json` and `src/i18n/as.json`. Each language is
loaded only when it is chosen, and the choice is remembered on the device. Page titles,
`<html lang>`, dates and numbers follow the language.

**Hindi is switched off for now.** Its texts and tests stay, but it is not in the language menu
and the app never starts in it. To offer it again, uncomment its line in `OFFERED` in
`src/app/core/i18n/languages.ts`.

- **Plurals** are groups with `one` and `other` entries, used as `{{ 'key' | plural: n }}` in
  templates or `notify.successCount('key', n)` in code.
- **Competency names, descriptions and level texts** come from the API in English. Other
  languages take them from the `catalog` section of their file, falling back to the API text.
- **Assessment levels** are still saved with the same English labels the backend already stores.
  Translated labels are only for display.

**Sheets for translators.** `npm run i18n:sheet` writes
`docs/translations/translations-hindi-assamese.xlsx`: every English text with a column per
language (filled in with the app's current text, for a translator to check and correct), where
the text appears, what to keep (placeholders, line breaks, singular and plural) and its key.
`node scripts/translation-sheet.mjs Assamese` writes one language only. When a sheet comes back,
its column replaces the texts in that language's file (same keys).

**Assamese** came from such a sheet. Texts added after it was sent were machine-translated;
`docs/translations/assamese-to-verify.xlsx` lists those, and the rows that had to be repaired,
for the translator to confirm. Two things differ from the other languages:

- Chrome has no Assamese dates, so dates show as in English (16 Nov 2026).
- There are no Assamese "learning process" pictures yet: the competency page shows the English
  ones (`LEARNING_PROCESS_DIR` in `src/app/core/catalog/media.ts`).

To add a language, for example Tamil:

1. Copy `src/i18n/en.json` to `src/i18n/ta.json` and translate the values. Keep the keys and the
   `{{placeholders}}` as they are.
2. Add it to `LANGUAGES` in `src/app/core/i18n/languages.ts`:
   `{ code: 'ta', label: 'தமிழ்', short: 'த', locale: 'ta-IN' }`.
3. The build now stops with two errors pointing at where the new file has to be listed: the
   loader (`src/app/core/i18n/translation-loader.ts`) and the test (`src/i18n/translations.spec.ts`).
   Add one line to each.
4. If Figtree, Noto Sans Devanagari and Noto Sans Bengali don't cover the script, add a font,
   for example `npm i @fontsource/noto-sans-tamil`. Add its CSS file to the `styles` list in `angular.json`,
   next to the other `@fontsource` files, and add the family to `--font-sans` in
   `src/styles/_tokens.scss`.
5. Run `npm test`. It fails if the new file is missing any key or placeholder.

## Tests

- **Unit tests** (Vitest, run with `npm test`) cover the business rules: age, session numbering,
  matching results to children, dashboard counts, the Excel export, validators and API mapping.
  They also cover sign-in, guards, interceptors and the translation files. They run in the
  Asia/Kolkata time zone so that date bugs show up.

## Backend

The API address is set in `src/environments/environment.ts` (development) and
`environment.prod.ts` (production). The app sends the same requests and fields as the old one, so
it can be deployed without backend changes. (For example, the child form asks for the first and
last name, as the old one did, and sends them joined with a space as the one `name` the API
keeps; editing splits it at the first space.) Before it goes live, the backend still needs:

1. **`GET /children` limited** to the caller's centre or area. Today every worker's device
   receives every centre's children.
2. **Role checks on every endpoint.** The app hides screens, but only the server can enforce
   access.
3. **`child_id` in the assessment table** (`GET /assessments/anganwadi/{id}/competency/{id}`).
   Without it the app matches results to children by name, which only works for names that are
   unique in the centre: two children with the same name get no results shown.

**The role dashboards** use two endpoints, described with examples in `docs/DASHBOARD-API.md`
and implemented in `src-backend` (`SessionDashboardController`): `GET /dashboard/center/{id}`
(one centre, replacing 19 requests) and `GET /dashboard/area` (a sector, project, district or
state). The area endpoint returns the change between **every pair** of sessions, since users can
compare any two. The app also works with a server that doesn't have them yet: the worker's
dashboard falls back to the older endpoints, and the officials' dashboards say their reports
aren't available yet.

The live API is on HTTPS; plain HTTP is redirected, which turns the login `POST` into a `GET`, so
always use the `https://` address.

See `docs/SECURITY.md` for the full list, "Needs the backend" in `docs/CODE-REVIEW.md` for
what the latest review added, and section I of `docs/AUDIT.md` for optional improvements.

## Deployment

`docs/DEPLOYMENT.md` has ready-made nginx and Apache configuration: routing for a single-page
app, caching, HTTPS and the security headers, including the Content-Security-Policy.

## The old app

The previous version's source code has been removed. It is still in the git history if you
ever need to look something up.

## Troubleshooting

- **`npm install <package>` fails with "Cannot read properties of null (reading 'edgesOut')".**
  This is an npm 10 bug that showed up while upgrading Vitest. Retry with `--legacy-peer-deps`.
  `npm ci` and `npm install` from the lockfile work normally.
- **A blank page or "failed to fetch dynamically imported module" after a deploy.** The app
  reloads itself once to pick up the new version. If it keeps happening, check that
  `index.html` is served with `Cache-Control: no-cache` (see `docs/DEPLOYMENT.md`).
