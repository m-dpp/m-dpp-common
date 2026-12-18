# m-dpp-common — how the code is organised

For someone about to change this code. What belongs in this library and how to use it from a
service is in the [README](README.md); the design of the RBAC engine and of the identity seam is
in [`doc/meta/DESIGN.md`](doc/meta/DESIGN.md); why things are the way they are is in the
decision log, [`doc/meta/CLAUDE.md`](doc/meta/CLAUDE.md). This page is the map.

## What this is

Two libraries in one repo, versioned together. Neither imports an application, and neither knows
what a product, a declaration or a test is.

| Library | Used by | How it reaches them |
|---|---|---|
| `backend/` — the Python package `m_dpp_common` | the back ends of dpp-app, m-dpp-app and m-dpp-identity | on a server, installed from the **tag** named in each service's `requirements.txt`; on a laptop, the sibling clone is mounted over it |
| `frontend/` — the package `@m-dpp/ui` | the front ends of dpp-app and m-dpp-app | always the sibling clone, as a `file:` dependency |

That difference matters when you change something: a front-end change reaches a server at the
next deploy; a back-end change reaches a server only after a new tag (see "Releasing").

## The back end: `backend/src/m_dpp_common/`

| Module | Does |
|---|---|
| `rbac/engine.py` | the access engine: may this principal do this to this kind of thing, and which attributes may it read and write |
| `rbac/models.py` | the RBAC tables as mixins; each service binds them to its own database |
| `rbac/admin.py` | the `/admin/rbac` API every service mounts, built from that service's models |
| `rbac/platform.py`, `rbac/seed.py` | the roles and policy defaults the platform starts with, and seeding them |
| `rbac/migration.py` | schema helpers for a service that mounts the tables |
| `roles.py` | the role names, as constants |
| `identity/` | the client for m-dpp-identity, and `get_principal` built on it — with a short cache |
| `auth/` | where the caller's identity and acting organisation are read from in a request |
| `scoping.py` | the tenancy filters: what a listing shows to whom |
| `gs1.py` | GS1 numbers: check digits, and where identifiers are said to live |
| `db.py`, `orm.py` | database plumbing and column mixins |

## The front end: `frontend/src/`

| Folder | Does |
|---|---|
| `design/` | tokens and primitives: Button, Card, Modal, Table, Field, … |
| `auth/` | signing in with the identity provider (OIDC with PKCE), keeping and renewing the tokens |
| `api/`, `identity/`, `mdpp/` | typed clients: the host app's own API, m-dpp-identity, and mdpp-app |
| `screens/` | the administration screens every app shows: Login, Organisations (with keys and API keys), Users and links, Members, Access control (`Rbac*.tsx`) |
| `screens/mdpp/` | mdpp-app's screens — Declarations, Tests, Fibre taxonomy — here because dpp-app shows them too |
| `components/AttrsEditor/` | the attribute editor: `model.ts` is the tree and its JSON, with no React in it; the other files are the rows and dialogs |
| `components/Comparison/` | how a declared-versus-tested comparison is drawn |
| `hierarchy/` | pure functions: which claim each level of a product chain inherits |
| `i18n/` | translation, and every sentence of the shared screens in English and Dutch (`bundles/`) |
| `passport/` | the "open the passport" button and where it leads |

A screen lays things out; its logic lives in pure functions or a hook beside it, and those carry
the unit tests (`*.test.ts`).

## Tests and checks

| What | Where | Run |
|---|---|---|
| Back-end tests | `backend/tests/` | `pytest -q` in `backend/` |
| … of which the `/admin/rbac` API end to end | `tests/test_rbac_admin_flow.py` | needs a PostgreSQL: set `TEST_DATABASE_URL`; skipped without it |
| Front-end tests | `frontend/src/**/*.test.ts` | `npm test` in `frontend/` |
| Lint, dead code | ruff + vulture; eslint + knip | see "Code checks" in the README |

CI (`.github/workflows/ci.yml`) runs all of them, with a PostgreSQL for the end-to-end tests,
and fails on lint. The linter also limits size: a Python function over 15 branches or 60
statements fails the build; a TypeScript function over 150 lines or a file over 500 is reported.

Because three services depend on this library, check a change from their side too: run their
tests against the sibling clone (their development containers already use it).

## Releasing

See "Versioning" in the README. In short: bump the version in `backend/pyproject.toml` and
`frontend/package.json` together, tag `vX.Y.Z`, push the tag, then move each service's
`requirements.txt` to the new tag. A service that imports something new from this library will
not build on a server until that tag exists — push the tag first.

## Where to make a change

| To … | Touch |
|---|---|
| change how access is decided | `rbac/engine.py` — and read `doc/meta/DESIGN.md` §3 first |
| add a platform role | `roles.py`, `rbac/seed.py`, `rbac/platform.py`, `frontend/src/api/roles.ts`; each service's own policy defaults |
| change the Access control screen or its API | `frontend/src/screens/Rbac*.tsx`; `rbac/admin.py` |
| change a shared sentence | `frontend/src/i18n/bundles/`, in both languages |
| change how a value's type is read in the editor | `components/AttrsEditor/model.ts` **and** passport-app's `values.py`; the two share a list of cases |

After a change that matters, add a line to the decision log.
