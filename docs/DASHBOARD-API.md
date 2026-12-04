# Dashboard API (the role dashboards' endpoints)

The app now has a dashboard for each role: Anganwadi worker (AWW), Supervisor, CDPO, and the same
view for DPO and State officials. They need **2 endpoints**, described here. Both are
implemented in `src-backend` (`SessionDashboardController`, `SessionDashboardService`, tests in
`tests/Feature/SessionDashboardTest.php`), and the app calls exactly these URLs.

> **Implemented 16 Oct 2026** in `src-backend`, next to the backend's own dashboard endpoints
> (`/dashboard/summary`, `/dashboard/awc-competency-gaps`, …), which the app doesn't use. Fixed
> in those at the same time: they counted only the old spellings ("Beginner", "Advanced", "PSR",
> so every result saved by the current app was "unclassified"), now every spelling in the table
> below (`App\Support\ReadinessLevel`); DPO accounts got nothing (403 or empty), now their
> district; project and sector had to match letter for letter, now trimmed and ignoring case;
> `GET /dashboard` failed for workers (arguments in the wrong order).

> **Changed 16 Oct 2026**, before implementing:
>
> - **No mentoring visits.** The dashboards don't record or count follow-up visits: supervisors
>   and CDPOs see from the data which centres need support (mentoring, follow-up) and in which
>   skills. The former endpoints 3 and 4 (`/mentoring-visits`), the `mentoring_visits` table
>   and the `mentoring` fields of endpoints 1 and 2 are dropped: don't build them.
> - **Any two sessions.** Users pick any sessions to compare (S1 · S3, S2 · S4, …), not only
>   neighbouring ones. In endpoint 2, `competencies[].changes` is an object with **every pair
>   of sessions** (`"1-2"` … `"3-4"`), instead of a list of the three neighbouring pairs (the
>   app still reads the old list, as neighbouring pairs only). Endpoint 1 needs nothing new: it
>   already returns every session, and the app compares them itself.

| #   | Endpoint                                   | Used by                                         | Before                                                                                                                    |
| --- | ------------------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | `GET /api/dashboard/center/{anganwadi_id}` | AWW dashboard; any official who opens a centre  | 19 requests: `/competencies`, `/children` (every centre's children) and 17× `/assessments/anganwadi/{id}/competency/{id}` |
| 2   | `GET /api/dashboard/area?level=…`          | Supervisor (sector), CDPO (project), DPO, State | Not possible (would be hundreds of requests)                                                                              |

After this, **every dashboard screen loads with one request** (plus `/competencies`, which the app
already caches).

---

## Rules for both

**Authentication.** `auth:api` (Bearer token), like `/users`.

**Who may see what — enforce on the server, return `403` otherwise.** The app hides what a user may
not open, but only the server can enforce it.

| Role            | May read                                                                |
| --------------- | ----------------------------------------------------------------------- |
| `aww`           | Their own centre only (`users.anganwadi_id`)                            |
| `supervisor`    | Centres with the same `district_id`, `project` and `sector` as the user |
| `cdpo`          | Centres with the same `district_id` and `project`                       |
| `dpo`           | Centres with the same `district_id`                                     |
| `stateofficial` | Centres with the same `state_id`                                        |
| `admin`         | Everything                                                              |

Compare `project` and `sector` trimmed and case-insensitively (they are free text on both
`users` and `anganwadi_centers`). Project names are only unique within a district and sector
names within a project, so always match the district (and project) too.

**Levels are sent as codes 1–4:** 1 Beginning, 2 Progressing, 3 Advancing, 4 School Ready. The
codes only name a level and keep the order; the app never shows them, adds them up or averages
them.
`assessments.observation` holds text, and older rows hold other spellings. Map it like this
(trim, lower-case, collapse spaces), the same table the app uses (`src/app/core/models/level.ts`):

| Stored `observation`                                                              | Level                             |
| --------------------------------------------------------------------------------- | --------------------------------- |
| `Beginning`, `Beginner`, `1`                                                      | 1                                 |
| `Progressing`, `2`                                                                | 2                                 |
| `Advancing`, `Advanced`, `3`                                                      | 3                                 |
| `School Ready`, `School-Ready`, `SchoolReady`, `PSR`, `Primary School Ready`, `4` | 4                                 |
| anything else                                                                     | `null` (still counts as assessed) |

**Sessions** are `assessments.attempt_number` (1–4).

**Dates** are `YYYY-MM-DD` in India time (Asia/Kolkata). An assessment's date is its
`created_at` (`POST /assessments` validates `assessment_date` but doesn't store it).

**Children** are the centre's current children (`children.anganwadi_id`), with all of their
assessments, as `GET /assessments/anganwadi/{id}/competency/{id}` does today.

**Competencies** are all rows of `competencies` (17 today). The app maps ids to names and domains
with `GET /competencies`, so responses only carry ids.

**Counts are whole numbers, never `null`.** Return plain JSON objects (a `{ "data": … }` wrapper is
also accepted). Please enable gzip on the API: these answers compress about 8–10 times.

**Errors:** `401` not signed in, `403` outside the user's area, `404` unknown centre or area,
`422` missing or invalid parameters.

The exact types the app reads are in `src/app/core/models/dashboard.ts` (`ApiCenterDashboard`,
`ApiAreaDashboard`). The parser tolerates missing optional fields and
numbers sent as strings, but please follow the shapes below.

---

## 1. `GET /api/dashboard/center/{anganwadi_id}`

One centre: its children and **every** recorded result (each child × competency × session).
The app works out everything else (who needs help, session comparisons, domain bars, each
child's report) from this.

```json
{
  "center": {
    "id": 12,
    "name": "Bhetapara AWC",
    "code": "AWC-12",
    "project": "Dispur",
    "sector": "Beltola",
    "district": { "id": 16, "name": "Kamrup Metropolitan" },
    "state": { "id": 4, "name": "Assam" },
    "workers": [{ "id": 5, "name": "Rina Das" }]
  },
  "children": [
    { "id": 101, "name": "Ananya Das", "gender": "Girl", "date_of_birth": "2021-03-14" },
    { "id": 102, "name": "Bishal Bora", "gender": "Boy", "date_of_birth": "2020-11-02" }
  ],
  "results": [
    { "child_id": 101, "competency_id": 1, "session": 1, "level": 2, "date": "2026-07-01" },
    { "child_id": 101, "competency_id": 1, "session": 2, "level": 3, "date": "2026-09-02" },
    { "child_id": 102, "competency_id": 1, "session": 1, "level": null, "date": "2026-07-01" }
  ],
  "generated_at": "2026-10-15T10:00:00+05:30"
}
```

| Field            | Meaning                                                                      |
| ---------------- | ---------------------------------------------------------------------------- |
| `center.workers` | Users with role `aww` and this `anganwadi_id` (can be empty)                 |
| `children`       | Every child with `children.anganwadi_id` = this centre                       |
| `results`        | One row per `assessments` row of those children; `level` per the table above |

```sql
-- results
SELECT a.child_id, a.competency_id, a.attempt_number AS session, a.observation,
       DATE(CONVERT_TZ(a.created_at, '+00:00', '+05:30')) AS date
FROM assessments a
JOIN children c ON c.id = a.child_id
WHERE c.anganwadi_id = :anganwadi_id;
```

Size: about 25 children × 17 competencies × 4 sessions = 1,700 rows at most (about 100 KB,
10 KB gzipped).

On a server without this endpoint (a `404`), the app falls back to the old 19 requests, so
the worker dashboard works before and after the backend is deployed.

---

## 2. `GET /api/dashboard/area?level=…`

An area and its units, **as counts only** (no children's names). One endpoint serves every
official, and the app's drill-down (project → sector → centre) calls it again one level down.

| `level`    | Required parameters                | `units` are                                      |
| ---------- | ---------------------------------- | ------------------------------------------------ |
| `state`    | `state_id`                         | the state's districts                            |
| `district` | `district_id`                      | the projects in the district                     |
| `project`  | `district_id`, `project`           | the sectors in the project (CDPO)                |
| `sector`   | `district_id`, `project`, `sector` | the Anganwadi centres in the sector (Supervisor) |

Example: `GET /api/dashboard/area?level=project&district_id=16&project=Dispur` (one unit shown,
two of its 17 competencies):

```json
{
  "area": {
    "level": "project",
    "name": "Dispur",
    "state": { "id": 4, "name": "Assam" },
    "district": { "id": 16, "name": "Kamrup Metropolitan" },
    "project": "Dispur",
    "sector": null
  },
  "unit_level": "sector",
  "units": [
    {
      "key": { "district_id": 16, "project": "Dispur", "sector": "Beltola" },
      "name": "Beltola",
      "code": null,
      "lead": "Mitali Bora",
      "centers": 9,
      "children": 176,
      "coverage": [
        { "session": 1, "assessed": 163, "complete": 150 },
        { "session": 2, "assessed": 142, "complete": 98 },
        { "session": 3, "assessed": 87, "complete": 65 },
        { "session": 4, "assessed": 0, "complete": 0 }
      ],
      "competencies": [
        {
          "competency_id": 1,
          "levels": [
            [21, 97, 43, 1],
            [15, 60, 61, 6],
            [16, 24, 35, 12],
            [0, 0, 0, 0]
          ],
          "changes": {
            "1-2": [80, 52, 7],
            "1-3": [62, 20, 3],
            "1-4": [0, 0, 0],
            "2-3": [41, 39, 4],
            "2-4": [0, 0, 0],
            "3-4": [0, 0, 0]
          }
        },
        {
          "competency_id": 2,
          "levels": [
            [30, 92, 38, 2],
            [18, 64, 55, 5],
            [12, 30, 33, 12],
            [0, 0, 0, 0]
          ],
          "changes": {
            "1-2": [80, 57, 5],
            "1-3": [60, 22, 3],
            "1-4": [0, 0, 0],
            "2-3": [44, 36, 4],
            "2-4": [0, 0, 0],
            "3-4": [0, 0, 0]
          }
        }
      ]
    }
  ],
  "generated_at": "2026-10-15T10:00:00+05:30"
}
```

| Field                           | Meaning                                                                                                                                                                                                                                        |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `area`                          | The area asked for, with the names of every level above it (for breadcrumbs)                                                                                                                                                                   |
| `unit_level`                    | `district`, `project`, `sector` or `center`                                                                                                                                                                                                    |
| `units[].key`                   | The parameters that open this unit: district `{state_id, district_id}`, project `{district_id, project}`, sector `{district_id, project, sector}`, centre `{anganwadi_id}`                                                                     |
| `units[].name`, `code`          | Unit name; `code` = `anganwadi_centers.code` for centres, `null` otherwise                                                                                                                                                                     |
| `units[].lead`                  | Who is in charge, if known: the centre's AWW, the sector's supervisor, the project's CDPO, the district's DPO (or `null`)                                                                                                                      |
| `units[].centers`               | Centres in the unit (1 for a centre)                                                                                                                                                                                                           |
| `units[].children`              | Children in those centres                                                                                                                                                                                                                      |
| `coverage[s]`                   | Session `s` (1–4, always 4 entries): `assessed` = children with at least one result; `complete` = children with a result in **every** competency                                                                                               |
| `competencies[].levels[s]`      | Session `s` (index 0 = session 1, always 4 entries): how many children are at `[Beginning, Progressing, Advancing, School Ready]`. Unrecognised observations are not counted                                                                   |
| `competencies[].changes["a-b"]` | Every pair of sessions `a` < `b`, always all six keys: `"1-2"`, `"1-3"`, `"1-4"`, `"2-3"`, `"2-4"`, `"3-4"`. Among children with a level in **both** sessions, how many `[went up, stayed, went down]` from `a` to `b` (`[0, 0, 0]` when none) |

- Include **every** unit of the area, also those with no children or results (zeros), every
  competency, and sort units by name.
- A unit's numbers must add up from its centres: the app compares levels and shows sums. A sector
  asked for directly (`level=sector`) must give the same totals as that sector's row under
  `level=project`.

Sketch (centre units; group by `ac.sector` / `ac.project` / `ac.district_id` for the others):

```sql
-- levels: children per competency, session and level
SELECT ac.id AS unit, a.competency_id, a.attempt_number AS session,
       <level from a.observation> AS level, COUNT(*) AS n
FROM assessments a
JOIN children c ON c.id = a.child_id
JOIN anganwadi_centers ac ON ac.id = c.anganwadi_id
WHERE ac.district_id = :district_id AND ac.project = :project AND ac.sector = :sector
GROUP BY unit, a.competency_id, session, level;

-- changes: the same child and competency in any two sessions, earlier → later
SELECT ac.id AS unit, a1.competency_id,
       a1.attempt_number AS from_session, a2.attempt_number AS to_session,
       SUM(l2 > l1) AS went_up, SUM(l2 = l1) AS stayed, SUM(l2 < l1) AS went_down
FROM assessments a1
JOIN assessments a2 ON a2.child_id = a1.child_id
                   AND a2.competency_id = a1.competency_id
                   AND a2.attempt_number > a1.attempt_number
JOIN children c ON c.id = a1.child_id
JOIN anganwadi_centers ac ON ac.id = c.anganwadi_id
WHERE … (same area filter)
GROUP BY unit, a1.competency_id, from_session, to_session;
-- l1, l2 = mapped levels, both not null. Key each row "{from_session}-{to_session}" and fill
-- the pairs with no rows with [0, 0, 0].

-- coverage: per child and session, how many competencies have a result
SELECT unit, session, COUNT(*) AS assessed, SUM(done = :competency_count) AS complete
FROM (SELECT ac.id AS unit, a.child_id, a.attempt_number AS session,
             COUNT(DISTINCT a.competency_id) AS done
      FROM assessments a JOIN children c … JOIN anganwadi_centers ac …
      WHERE … GROUP BY unit, a.child_id, session) t
GROUP BY unit, session;
```

Mapping `observation` to a level once, in SQL (`CASE LOWER(TRIM(observation)) WHEN …`) or,
better, in a stored column filled on save, keeps these queries simple.

Performance: these are grouped queries over one area's assessments. The existing unique index
`assessments(child_id, competency_id, attempt_number)` serves the join for changes; add an index
on `anganwadi_centers(district_id, project, sector)`. State and district answers can be cached
for a few minutes. Size: a sector of 25 centres is about 15,000 numbers (≈80 KB, ≈10 KB gzipped).

On a server without this endpoint, officials see "Area reports are not available yet".

---

## What the app works out itself (no backend work)

So the server only counts. These rules live in the frontend, with tests, and can be tuned
without backend changes; they are here so the client can review them.

| Dashboard        | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Code                                                       |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| All              | Sessions are picked in a dropdown, one or more. The comparison is the first chosen → the last chosen (S1 · S2 · S3 compares S1→S3; one session shows no comparison). It opens on every session with at least half the children assessed (`READY_SHARE`); a session still under way is marked "in progress", one with no results can't be picked. The choice stays in the address (`?sessions=1,3`) while drilling down                                                                                                                                                                                                                  | `features/dashboard/model/sessions.ts`                     |
| AWW              | A child needs help in a competency when they are at **Beginning** in the last chosen session, or their level **went down** since the first. A child needs **focused** help (listed, counted) at a score of 3: Beginning = 1 point, went down = 2 points per competency                                                                                                                                                                                                                                                                                                                                                                  | `features/dashboard/model/center-model.ts` (`FOCUS`)       |
| AWW              | No level is ever a number. A skill shows how many children are at each level. A domain, the assessment cards and the Overall card show the **average per skill**: the children at a level (or who went up, stayed, went down; or who need help) in all their skills, divided by the number of skills, in whole children. Each card still adds up to the children: the averages are rounded down and the children left over go to the largest remainders (`perSkillParts`), and the Overall card also counts those not assessed in both sessions. A child shows how many of their skills are at each level, and how many went up or down | `center-model.ts`                                          |
| Supervisor, CDPO | A competency is a **gap** for a unit when more children went down than up (at least 2), when half or more of its results are at Beginning, or when its share at Beginning is at least 15 percentage points above the area's (whole percents, as shown); ignored under 5 results                                                                                                                                                                                                                                                                                                                                                         | `features/dashboard/model/area-model.ts` (`SUPPORT_RULES`) |
| Supervisor, CDPO | A unit **needs support** (mentoring, follow-up) at a score of 3: a competency that went down = 3, each other gap = 1, fewer than half the children assessed = 3. Its gaps are the skills to work on                                                                                                                                                                                                                                                                                                                                                                                                                                     | `area-model.ts`                                            |
| Supervisor, CDPO | Units, skills and sessions show the **share of results at Beginning** and **at School Ready** (whole percents), never an average level. Their Excel counts per level and changes are the average per skill, in whole children                                                                                                                                                                                                                                                                                                                                                                                                           | `features/dashboard/model/levels.ts`                       |

---

## Deploying

1. Deploy `src-backend` (no migration needed: the endpoints only read).
2. Check against real data: the worker's dashboard (`/dashboard`), a supervisor's (`/supervisor`),
   a CDPO's (`/cdpo`), drilling down to a centre and a child.

The acceptance checks below are covered by `tests/Feature/SessionDashboardTest.php`
(`php artisan test`, on in-memory SQLite):

- An AWW gets `403` for another centre's `/dashboard/center/{id}`; a supervisor for a centre or
  sector outside their own.
- `level=project` units add up to the same totals as asking for each sector with `level=sector`.
- A child with Session 1 = Advancing and Session 2 = Progressing in a competency is counted in
  that competency's `changes["1-2"]` as "went down". If Session 3 = School Ready, they are also
  counted in `changes["2-3"]` and `changes["1-3"]` as "went up".
- Every competency has all six `changes` keys, also with no results (`[0, 0, 0]`).
