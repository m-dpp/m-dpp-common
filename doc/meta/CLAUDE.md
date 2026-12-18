<!-- ============================================================= -->
<!-- SHARED SYSTEM CONTEXT — keep this block ~identical across all  -->
<!-- repos' CLAUDE.md. It is short and stable. Repo-specific detail -->
<!-- goes BELOW this block, per repo. Update all copies together    -->
<!-- if a system-wide fact changes.                                 -->
<!-- ============================================================= -->

# mDPP — system context

Molecular Digital Product Passport: a **verifiable textile DPP** where the fibre composition a
manufacturer *declares* is checked against what a laboratory *molecularly analyses*. The
declared-vs-evidenced gap is the contribution. (HvA Responsible AI Lab + Fashion Technology; HAN
lab; partners Byborre, Candour, New Order of Fashion.)

**Four components, independently deployable, plus one shared service:**
- **dpp-app** — reference DPP: product identity + hierarchy + generic attrs. Agnostic of
  composition. A single **`Product`** entity (model/variant/batch/item collapsed; level derived
  from the GS1 path). NOT "the core".
- **mdpp-app** — the molecular extension (the contribution): declarations + tests/results.
  **Flat & hierarchy-agnostic**, keyed by GS1 path; attaches to ANY DPP.
- **passport-app** — the **concentrator/viewer**: merges DPP + mDPP, applies hierarchy *if present*,
  compares declared vs. tested across levels.
- **m-dpp-identity** — the shared **identity service**: organisations (incl. the platform
  organisation and public keys), subjects, memberships, roles + role assignments, principal
  resolution, identity audit. Backend only; its admin screens live in mdpp-common.
- **mdpp-common** — shared library: the **RBAC** engine, the platform role/permission definition,
  the **identity client** + auth seam, and the shared admin UI. Imports no app; entity-agnostic.

**System-wide rules:**
- Services share **standards** (GS1 identifiers, OIDC, JSON-LD/CIRPASS vocab) and the **library** —
  **no runtime calls between services, with ONE deliberate exception: both apps call
  m-dpp-identity.** Identity is *infrastructure* (like the database or the IdP), not a peer app.
  mdpp still has no runtime dependency on dpp, and neither app depends on the other.
- **Hierarchy lives in dpp-app; mdpp is flat; the concentrator applies hierarchy if present.**
- Products are referenced across services by **GS1 path**; internally each app keys by surrogate UUID.
- **Organisations are referenced across services by the identity service's UUID** — one id per
  organisation, system-wide. GLN stays optional (in attrs); RBAC keys on that id, never on GLN.
- **JSON-LD** is added at the serialization boundary only.
- Vocabulary priority: **schema.org → GS1 Web Vocab → CIRPASS-2 `dpp:` → `mdpp:`** (gaps only).
- Organisations: type from **assigned roles** (no `operator_type`).

**Superseded system-wide — do NOT reintroduce:** four separate model/variant/batch/item
entities/tables · a stored `granularity`/`level` column · GS1 path as a primary key · horizontal
inheritance · a Ticket entity · a replicated tree / `inherited_from` **in mdpp** · inheritance logic
inside mdpp · mdpp writing into dpp · a separate Laboratory entity · `operator`/`operator_type` ·
GLN as a required column or an RBAC key · level in the RBAC key · **per-app `organisations` /
`subjects` / `memberships` / `roles` / `organisation_roles` tables** · **`Organisation.external_key`
and any cross-app organisation reconciliation** · **`platform_definition_checksum` and the
"compare both Abouts to spot drift" safeguard** (there is one copy now, so there is no drift).

<!-- =============== END SHARED SYSTEM CONTEXT =============== -->

---

# mdpp-common — repo context

> This repo = the **shared library** used by dpp-app, mdpp-app and m-dpp-identity. It owns the
> **RBAC** engine, the platform role/permission definition, the **m-dpp-identity client** + auth
> seam, and the shared admin UI. It **imports no app** and must stay **entity-agnostic** (it
> operates on `(entity_type, attribute)` + stored role data, not on any app's specific models).
> Changes here ripple to every consumer — if a change would force a client change, flag it first.

## What LEFT this library (0.12.0)

Organisations, subjects, memberships, roles and role assignments moved to **m-dpp-identity**. They
were mixins each app bound to its own tables, so the same company existed twice with two ids; see
that repo's DESIGN §1. **Do not reintroduce them here**, and do not add a compatibility shim: an
app that still binds them is an app that has not been migrated.

Gone with them: `OrganisationMixin` · `SubjectMixin` / `MembershipMixin` · `make_organisation_router`
· `make_subjects_router` · `resolve_principal` (the local-table one) · the `X-Dev-Role` stub ·
`Organisation.external_key` · `platform_definition_checksum`.

## The identity client (`m_dpp_common.identity`)
- `IdentityClient` — typed async httpx client; `IDENTITY_API_BASE` + `IDENTITY_SERVICE_TOKEN`.
- `make_get_principal(client=...)` — the same principal dict as before, resolved over HTTP. It
  forwards the caller's access token (`auth.bearer_token`, the only identity source) and
  `X-Acting-Org` (`auth.acting_organisation`); identity validates. Refused token → 401.
- **An outage is 503, never a fallback to `public`** — a fallback turns an outage into a silent
  demotion and blames the user's role.
- `PrincipalCache` — TTL (default 5s) on `(access token, acting_org)`; failures are never cached.
- `wait_for_identity` — polls `/health` at startup and **gives up without stopping the boot**.

## Roles — DYNAMIC (data, not hardcoded), and defined in identity
Roles are **stored records**, addable at runtime; not a fixed enum. `rbac/platform.py` and
`JRC_ROLES` stay here as the ONE definition identity seeds roles from and the apps seed their
default permissions from. The `roles` table itself is identity's.
An app therefore passes `include_roles=False, include_organisation_roles=False` to
`make_rbac_router`, and sets `__role_foreign_key__ = False` on its permission models — there is no
local `roles` table to reference. Roles are **actor identities**; access lives in the permission
engine, not in role names.

## RBAC — two layers
1. **Resource-level** gate: role x resource-type (e.g. `product`, `organisation`) x operation.
2. **Attribute-level** filter: **keyed on `(entity_type, attribute)`** — entity_type is coarse
   (`product`, `organisation`), **NOT** a granularity level. Strips unreadable keys from responses;
   **rejects (403) writes that name an unwritable key** — never silently drops them. PATCH merges
   `attrs` onto the stored bag (`null` removes a key), so unnamed keys are never touched.
- **Resolve inheritance FIRST, then apply the attribute filter** (a rule follows an attribute
  through inheritance; do not filter per-level then merge).
- **Attributes are admin-addable per entity_type** — including **computed/derived** fields that are
  never stored (e.g. `parent_gs1_path`, `level`). Auto-discovery from stored data stays as a
  convenience but must coexist with, and never delete, manually-added attributes.
- Dashboard: dynamic roles; attributes per entity_type incl. manual/computed; add-role and
  add-attribute actions; per-attribute read/write per role.

### Why RBAC is shaped this way (history)
Originally keyed per entity = per **level** (model/variant/batch/item) -> broke inheritance (a
Model attribute lost its rule when inherited by a Variant). Removing the entity fixed that but
collided same-named attributes across entities. With dpp-app's four levels now a single `product`
entity, keying on **entity_type** is safe: inheritance resolves within the one product entity
(level-agnostic), so rules aren't fragmented by level, and entity_type only separates *different*
entities.

## Conventions
Async SQLAlchemy 2.0 + asyncpg; Alembic; Pydantic; FastAPI. Any schema change -> a migration
(shown before applying), migrating existing role/permission data without loss. Keep the engine
entity-agnostic.

## Decisions log (mdpp-common)
- RBAC attribute key = `(entity_type, attribute)`; entity_type = product/organisation, not level.
- Roles are dynamic stored data (dashboard renders them dynamically); not hardcoded.
- Attributes admin-addable per entity_type, incl. computed/never-stored fields; discovery coexists.
- Resolve inheritance first, then filter.
- operator -> organisation; GLN optional in attrs; type from roles; RBAC keys on internal id.
- User represents an organisation; org's role is the authority (no per-user roles for MVP).
- 2026-09-11: write-side attribute RBAC *rejects* (403, naming the keys) instead of silently
  filtering; PATCH `attrs` merges (null removes a key) and never replaces the bag — replacing let
  any role with update rights erase keys it could not write. `assert_writable_attrs` +
  `orm.apply_attrs_patch`; `filter_writable_attrs` kept as legacy only.
- 2026-09-19: repo split into `backend/` (Python lib, install with `#subdirectory=backend`) and
  `frontend/` (`@m-dpp/ui`, React/TS/Vite library consumed as a local `file:` package, source
  exports — no build step). Neither is an app.
- 2026-09-19: the Jinja RBAC dashboard is gone; `/admin/rbac` is JSON only. The admin UI (RBAC,
  organisations, users & links, acting-as) lives in the shared React library.
- 2026-09-19: auth seam = `SubjectMixin` + `MembershipMixin` (one organisation per subject) +
  `resolve_principal` (identity → subject → organisation → active roles). Only `dev_identity.py`
  (`X-Dev-Sub`) is temporary. No identity / unknown / unlinked → the anonymous role
  (`RBAC_ANONYMOUS_ROLE`, default `public`), never a privileged default.
  (Superseded 2026-12-01: the development identity was removed entirely; the access token is the
  only identity source.)
- 2026-09-19: a principal carries `roles` (list); the engine applies **union** semantics (allowed
  if any held role allows; readable/writable if any may). `principal["role"]` kept as compat.
- 2026-09-19 (0.10.0): the RBAC admin router and the subjects router pass the resource gate when
  the service passes `get_principal`/`rbac_engine` (resource types `rbac` and `subjects`). Only
  `GET /subjects`, `GET /me`, `GET /admin/rbac/roles`, `/entity-types`, `/organisation-roles` stay
  open. `administrator` joins the seed role list. `seed_rbac` defaults may be nested per resource
  type with a `"*"` fallback.
- 2026-09-19 (0.10.1): AttrsEditor leaf type `image` (image link). The value stays a plain URL
  string in `attrs` (no wrapper object, no schema); it is recognised by extension or
  `data:image` URI and rendered as a thumbnail. Only http(s)/data:image sources go into `<img>`.
- 2026-09-20 (0.11.0): the project-information banner is shared (`ProjectBanner` +
  `MDPP_PROJECT`); an app passes at most ONE app-specific line (`appNote`). dpp-app's local
  copy was deleted, not duplicated.
- 2026-09-20 (0.11.0): `src/mdpp/` is the one way any front-end reaches an mdpp-app instance —
  provider + typed client, base path RELATIVE (default `/mdpp-api`, never host:port) so the host
  proxies it and stays same-origin. It reuses the shared `identityStore`, so acting-as switches
  both APIs at once. No app-specific logic: no hierarchy, no chain walking, no verdict.
- 2026-09-20 (0.11.0): `Comparison` RENDERS mdpp's comparison object and computes nothing —
  that is what stops two front-ends drifting on how a verdict is shown. `within: null` (no
  tolerance anywhere in the fibre's chain) renders neutral, never as a pass; the specificity
  sentence is printed as given, never recomposed. The wire type is `TestComparison` so it does
  not collide with the component name.
- 2026-09-20 (0.11.0): `Declarations` / `Tests` take an optional `pathScope`. Scoping HIDES the
  search controls rather than pre-filling them — the identifier is not the user's to change when
  a host pinned it. Tests and results are one screen (same thing at two moments); composition is
  edited as fibre + percentage rows, never raw JSON, and the 100% total is shown but not enforced.
- 2026-09-20 (0.11.0): `FibreTaxonomy` screen. The taxonomy is not a side screen — `legal_name`
  and `tolerance` are the two comparison inputs defined there, so both are shown RESOLVED
  (effective tolerance badged on the tree, dimmed when inherited, with the ancestor named), and a
  node with no tolerance in its chain says so rather than looking like a pass.
- 2026-09-20 (0.11.0, tenancy addendum): a subject may hold SEVERAL memberships — the old
  `uq_membership_subject` is gone, uniqueness is (subject, organisation). Roles are NEVER merged
  across them: a user acts as one organisation at a time, and with several and none chosen,
  `resolve_principal` refuses rather than defaulting (defaulting would make authority depend on row
  order). Identity and acting context are separate mechanisms: the identity source PROVES who you
  are; `X-Acting-Org` SELECTS which membership is in force and is refused unless held.
- 2026-09-20 (0.11.0): `org_admin` is a boolean on the membership, not a role — organisation roles
  say what the ORGANISATION is and would apply to every member at once.
- 2026-09-20 (0.11.0): `platform_admin` (governs definitions) and `administrator` (operates an
  installation, reads but cannot rewrite the matrices) are distinct. `rbac/platform.py` is the one
  definition both apps seed from; `platform_definition_checksum` is the cross-app comparable digest
  (the per-app `permissions_checksum` is expected to differ and cannot reveal drift).
- 2026-09-20 (0.11.0): `scoping.py` names the three scopes — owned / visible-to-role / produced.
  Owning nothing matches NOTHING, never everything. Listing depth for a caller with no ownership
  claim is `PUBLIC_LISTING_DEPTH` (`all` | `model`, default `all`); an oversight role ignores it,
  and an unrecognised value falls back to the permissive default so a config typo cannot silently
  hide data.
- This resolves the open question "one organisation per user, or several": several.
- 2026-09-20 (0.11.0): `Organisation.external_key` — a stable name for the SAME organisation across
  services. Each app owns its own table and issues its own UUIDs, so an id means nothing outside the
  app that issued it; until now only the subject's `sub` crossed the boundary, which says WHO a user
  is but not WHICH organisation they act for. A front-end talking to two services (dpp-app's
  Molecular tab) must name one organisation to both, and a UUID cannot. `resolve_principal` accepts
  either the app's own id or the key. It is NOT an RBAC key and not an identifier of record —
  everything still keys on `id` internally, GLN stays optional in `attrs` — and it is nullable,
  because an organisation existing in one service only needs none.
- 2026-09-20 (0.11.0): `requestJson` defaults BOTH the identity and the acting organisation to the
  shared store. An app-specific client that passed only the identity left a multi-membership user
  unresolved, and the 403 blamed the role ("Role(s) public not permitted") on a user who plainly
  held it. The resource gate now appends the principal's own reason when it is anonymous.
- 2026-09-20 (0.11.0): `GS1_PEDANTIC` (default **true**) enforces the GTIN check digit and the
  strict GMN character set. Opposite default to `GLN_PEDANTIC` on purpose: a GTIN becomes a
  permanent key for a passport, and the check digit is the only thing that catches a transposed
  pair of digits before it is written; a GLN names a company and is recoverable. Leniency relaxes
  ONLY the checksum and the GMN charset — never the length, the digits, or the `/ ? #` that
  structure a path — so turning it back on can never change what an existing path means. The
  compose files set it false for demos; the error message names the flag.
- 2026-09-21 (0.12.0): organisations, subjects, memberships and roles moved to **m-dpp-identity**.
  This library keeps the CLIENT for reaching it, plus the RBAC engine — whose attribute and
  resource matrices genuinely are per app. BREAKING: every consumer must rebuild `get_principal`
  from `m_dpp_common.identity` and drop the moved model bindings.
- 2026-09-21 (0.12.0): the `roles.name` foreign key on the permission mixins is OPTIONAL
  (`__role_foreign_key__ = False`). An app has no local `roles` table now, so deleting a role in
  identity no longer cascades to an app's permission rows — an orphaned row matches nothing and is
  harmless, and a cross-service cascade was never available anyway.
- 2026-09-21 (0.12.0): `make_rbac_router` gained `include_roles` / `include_organisation_roles`
  (a service with no such table leaves them out) and two hooks —
  `validate_organisation_role` and `on_organisation_role_change` — so identity can refuse an
  operating role on the platform organisation and write its audit event INSIDE the same
  transaction. The role endpoints moved onto sub-routers to make the switches possible.
- 2026-09-21 (0.12.0): `PrincipalProvider` MERGES the permissions of two `/me` calls. Each service
  answers for the resource types it governs: identity for organisations/subjects/rbac, the app for
  its own entities. Asking only one would hide half the nav. `rbac` is reported by both and they
  agree, because both seed it from `rbac/platform.py`.
- 2026-09-21 (0.12.0): `Rbac` gained a SOURCE SWITCH (this app / Identity) because the matrices are
  per service, while the Roles tab always talks to identity. `RbacApi` is the slice both clients
  implement, which is what lets one screen serve both.
- 2026-09-21 (0.12.0): `useOrganisationsWithRole` lost its `source` argument and filters
  server-side. It existed because a picker whose value became a foreign key in service B had to
  list service B's organisations; there is one organisation table now. It never offers the platform
  organisation, which would only produce a 422 on submit.
- 2026-09-21: `comparison()` takes `declarationPath` and `comparisons()` a `declarationPaths` map —
  PLUMBING ONLY. `src/mdpp/` still derives nothing from the order of the paths it is given and does
  not know they form a chain; the host that has the hierarchy computes the map. `Comparison` renders
  `inherited` / `source_gs1_path` when present, because a verdict shown against a claim made on
  another identifier must name it — still rendering, still computing nothing.
- 2026-09-21: `src/hierarchy/` — the consumer-side rule for **which declaration is effective at each
  level of a chain**. This AMENDS the 2026-09-20 line that `src/mdpp/` carries no hierarchy and no
  chain walking: that still holds, and the mdpp client is untouched. The boundary is now "the CLIENT
  for a flat service knows nothing about hierarchy", not "the library knows nothing about it".
  The rule is shared because two viewers disagreeing about WHICH CLAIM a test was judged against
  would render different verdicts from the same evidence — the failure `Comparison` exists to
  prevent. It is pure and unit-tested, which it was not while inlined in dpp-app.
- 2026-09-21: `src/hierarchy/` is HANDED a chain and never goes looking for one. Deriving ancestry
  belongs to whoever owns the tree (dpp-app's `parent_id`, a partner's own model, passport-app's
  merge). A GS1 path cannot supply it: a batch and its model share no prefix, and a GMN is not
  derivable from a GTIN.
- 2026-09-21: `comparisonsAlongChain` was hoisted too, REVERSING the same-day decision to leave the
  fetching in dpp-app. "Don't design for an imaginary consumer" was applied too mechanically: the
  second pass is not optional, omitting it fails SILENTLY (every call succeeds, every verdict wrong
  in one direction), and that failure is exactly the bug this round fixed. Thirteen lines are not
  speculative generality when re-implementing them reproduces a known defect. A host with different
  fetching needs uses `effectiveClaims` directly — the rule must not differ, the round trips may.
- 2026-12-01: the `administrator` role is RETIRED — gone from `JRC_ROLES` and
  `COMMON_RESOURCE_DEFAULTS`; `platform_admin` holds `subjects` as it already did. This SUPERSEDES
  the 2026-09-19 (0.10.0) line that added it and the 2026-09-20 line that kept it distinct from
  `platform_admin`. `RETIRED_ROLES` maps a retired role to its successor and `retire_roles` cleans
  an existing installation at boot: successor rows absorb the retired role's grants (never
  narrowed), then the retired rows go — and, in identity, the assignments and the role record. It
  does NOT hand the successor role to organisations. Every service calls it before `seed_rbac`.
  `GOVERNING_ROLES` in `src/api/types.ts` is `platform_admin` alone.
- 2026-12-01: **the apps validate nothing.** `auth.bearer_token` only carries the access token;
  `make_get_principal` forwards token + dev header + acting organisation to m-dpp-identity, which
  validates and decides. SUPERSEDES every note that "the production switch is passing a JWT
  dependency as `identity=`". `InvalidCredential` → 401 (never cached, never anonymous). The
  principal cache key is `(sub, token, acting_org)` — without the token in it every signed-in
  person (sub=None) would be served the first one's principal. (Superseded 2026-12-01: the
  development identity was removed entirely; the access token is the only identity source, so no
  dev header is forwarded and the cache key is `(token, acting_org)`.)
- 2026-12-01: front-end sign-in is hand-written OIDC code flow + PKCE (`src/auth/oidc.ts`), NOT a
  provider SDK: it is the standard and nothing else, and this library is consumed as source by
  three apps, so a dependency here is a dependency in each build. Tokens live in `sessionStorage`
  (`authStore`), renewed before expiry; `requestJson` sends them and retries ONCE after a 401.
  The provider's address comes from identity's `/about` — no front-end carries one.
- 2026-12-01: `AuthGate` is the one place that sequences way-in → waiting for approval → almost there
  (or deactivated) → the application, so the apps cannot drift on what a person without access
  sees. Nobody is asked on whose behalf they work (a "Who are you working for?" page existed for a
  few hours and was removed as confusing): identity puts a person with several organisations in the
  first by name and the sidebar's "On behalf of" switches; a member of the platform organisation is
  a platform administrator and is offered no switch. Sign-out clears the acting organisation
  (shared computers) and ends the PROVIDER's session; a remembered organisation the person is not a
  member of is dropped, not obeyed. There is no identity picker: the development identity
  (`X-Dev-Sub`, `AUTH_DEV_IDENTITY`) was removed entirely the same day — everyone signs in.
- 2026-12-01: `Members` screen — what an org admin gets instead of Users & links: the people of the
  organisation they act for, add by email address, admin toggle, remove. The apps show it when
  `principal.is_org_admin && !can("subjects","list")`, so a platform admin sees only Users & links.
- 2026-12-01: Two languages, English and Dutch (`frontend/src/i18n/`). No library: `bundle({en, nl})`
  per screen (TypeScript refuses a key missing in Dutch), `useT(bundle)` in components,
  `translate(bundle, key)` outside React — called when the text is needed, never at module top
  level. `langStore` holds the language (localStorage `mdpp.lang`, default from the browser);
  `LanguageSwitch` in the toolbar and on the way-in page changes it in place and saves it with the
  person (`PATCH /me`, `subjects.language`), and the saved value is applied at sign-in. The
  provider's pages follow through `ui_locales`. Dutch addresses the reader as "u". NOT translated:
  data (role labels, organisation and fibre names), server error text, proper names. The apps keep
  their own bundles in their `src/i18n/`; menu labels are keys of the shared `navText` bundle.
- 2026-12-01: The "Invite someone" button and `createSubject` are gone, at the owner's request.
- 2026-12-01: `IdentityClient.list_organisation_keys`; `OrganisationKeys` (the "Signing keys"
  section of an organisation: list, register, revoke — public keys only) and `SignatureChip`
  (signed / not signed / signature invalid) wherever a test result is shown.
- 2026-12-14: 0.16.0 — `passport/` (`PassportButton`, `openPassport`, `passportBase`): the one way
  either app opens passport-app. It opens the window synchronously (popup blockers), renews the
  token if needed, then POSTs a hidden form (`access_token`, `acting_org`, `lang`) to
  `/preview/{gs1_path}` — a form body, never a URL. passport-app redirects to the public address
  when the product is public, so the button needs no knowledge of draft/published and works in
  mdpp-app, which has no product table. Host: `VITE_PASSPORT_BASE`, else `dpp.`/`mdpp.` →
  `passport.`, else `:3004`. Shown in the path cell of Declarations and Tests.
- 2026-12-14 (0.17.0): **An image link is stored by shape when its address does not say what it
  is.** SUPERSEDES the 0.10.1 entry's "no wrapper object". The owner chose "image link" for an
  address with no `.jpg` in it (image services hand those out), and the choice was gone at the next
  load, because the type was only ever inferred from the address. Now, as with the quantity:
  an address that names its format stays a plain string (existing data is never rewritten); any
  other non-empty value typed under "image link" is stored as `{"contentUrl": "…"}` — that ONE key,
  recognised by `isImageObject` only in exactly that shape. No `"@type"`: JSON-LD is added where
  data is served, never stored (considered and dropped; `contentUrl` is schema.org's name for the
  address of the file). A value that ARRIVED in that shape is written back in it untouched
  (`AttrNode.wrapped`), so opening and saving never rewrites what nobody edited; choosing another
  type by hand forgets it. Types are still never stored BESIDE the value — the shape is the type.
  `inference.cases.json` is run by `model.test.ts` AND, as a byte-identical copy, by passport-app's
  tests: the viewer's port of `inferType` (`passport-app/backend/app/values.py`) and this editor
  must classify every value alike. Change a rule on one side and the other side's tests fail.
- 2026-12-14 (0.17.0): AttrsEditor's `emit` passes READ-ONLY keys back exactly as they came. A row
  nobody can edit was still re-serialised from its node, and reading a value into the tree and
  writing it out is not always the identity (`{"value": 5, "unit": ""}` → `5`); the "change" was
  then named in the PATCH and the server refused the whole save over an attribute the person never
  touched. `ImageThumb` is keyed by its address, so a load that failed while typing does not stick.
- 2026-12-15 (0.17.2): `AttrsEditor` gains **`fixedKeys`** — the top-level keys are given: none
  added, renamed or imported; values, types and removal stay. For a host that lays ONE bag out
  through several editors (dpp-app's template form: one editor per attribute, the others' keys in
  `hiddenKeys`, which already pass through untouched). To make that usable the editor no longer
  rebuilds its rows when a new `value` arrives whose VISIBLE part is unchanged (`lastSeen`): a
  keystroke in one editor used to re-derive every sibling and unfold its objects. A single-editor
  host sees no difference. The editor still knows nothing about templates or sections.
- 2026-12-15 (0.17.1): **Every image link is stored as `{"contentUrl": "…"}`** — the owner's
  correction of 0.17.0, which wrapped only an address that did not name its format: "exactly as
  number + unit — if it is an image link, say that in the structure". So the STRUCTURE is the
  type and the address is not asked. A bare address that names an image format is still READ as an
  image (how images were stored before, and all existing data) and is written back as it came
  (`AttrNode.stored === "plain"`) until someone edits it into something else or chooses the type
  again; nothing is migrated and no untouched value is rewritten. `imageToJson` holds the rule.
- 2026-12-15 (0.18.0): **a text per language is a type of the AttrsEditor** (`texts`, "text per
  language"). The owner: whoever fills in a product should be able to give a text "in dutch,
  english and german" on the spot, stored as `{"en": …, "nl": …, "de": …}`. One input per
  language, any language can be added by its code; only languages with a text are stored (none
  left: an empty text). In VIEW mode the reader's language is shown (else the first there is),
  with the languages it has as small tags; "copy JSON" carries them all.
  - Recognised by shape, as every type is: `isLanguageTexts` — every key looks like a language
    code, every value is a text, and AT LEAST ONE key is a NAMED language (en, nl, or the host's
    `languages` prop — a template's). The named one is what keeps `{"id": …, "no": …}` an
    object. dpp-app's `is_localised` and passport-app's `layout.localised` follow the same rule.
  - `inferType` and `inference.cases.json` are UNCHANGED (they name the JSON shape, shared
    byte-for-byte with passport-app); `fromJsonValue` reads a text per language before it.
  - New props: `languages` (named + offered when a text is made per language; without it the
    reader's own language is offered) and, view mode, `labels` (top-level key → display name).
- 2026-12-18 (0.20.0): **the role names are constants**: `m_dpp_common/roles.py` (back end) and
  `api/roles.ts` (`ROLE`, front end). The library's own policy defaults, role list and scoping
  defaults use them; their VALUES are unchanged (checked against 0.19.0, and each service's
  policy checksum is the same). Import the module as `role_names`: services have local
  variables called `roles` (a principal's), and `roles.LABORATORY in roles` is an error that
  no linter reports. Not settings: the services' rules are written against these names.
- 2026-12-18: **`ARCHITECTURE.md`** at the repo root: the map of the code for whoever changes it next
  (what runs, the layers, each folder, tests and checks, where to make a change). It says what
  is, including where the layering is unfinished. Keep it true when a module moves. Also: the
  sample ticket in the register-a-test dialog no longer names the simulated laboratory.
- (Append new mdpp-common decisions here.)

- 2026-10-05 (0.13.0): AttrsEditor leaf types `link` and `quantity`, and **Import JSON**. A link is
  any http(s) URL that is not an image — a plain string, rendered as an anchor opening a new tab,
  the key serving as its label; no other scheme ever becomes clickable. A quantity is a number with a
  unit of measure stored as `{"value": 30, "unit": "cm"}` (schema.org `QuantitativeValue`, the GS1
  Web Vocab shape), recognised by that exact shape (`isQuantity`) and collapsing to a bare number
  when the unit is cleared, so data that never had a unit is untouched. Types are still never stored:
  every leaf type is inferred from the value, which is what lets a viewer with only the JSON render
  it the same way. Import JSON (`allowImport`, root, edit mode) merges a pasted object into the top
  level — an existing key is replaced in place, a new one appended — or replaces it; read-only keys
  are never touched by either. `mergeImported` / `parseImportedJson` are exported for hosts.
- 2026-10-05 (0.13.0): `comparisons()` RETHROWS anything but 403/404. It used to turn every failure
  into `null`, which whoever applies the inheritance rule (`effectiveClaims`) reads as "this level
  declares nothing" — so a failed lookup on the model silently produced the undeclared-everywhere
  verdicts the two-pass rule exists to prevent, with nothing on screen to say so. "Nothing here" and
  "not yours to read" remain answers; a failure is not an answer.
- 2026-10-05 (0.13.1): **copy JSON** on the AttrsEditor in both modes (`allowCopy`): the visible
  attributes, pretty-printed, to the clipboard, with a hidden-textarea fallback because a plain-http
  pilot is not a secure context and the async clipboard is absent there. The export half of Import
  JSON: a bag travels between products, or into a batch edit, through the clipboard. Hidden keys are
  not copied — what you cannot see you do not export. (0.13.2) `CopyJsonButton` is exported, so a
  host that shows one bag in pieces can switch the per-view buttons off and offer one for the whole.
- 2026-10-05 (0.13.3): `Tests` gained `onChanged`, fired after a test is registered, refreshed to a
  result or withdrawn. The "declare on the model, test on the batch did not link" demo fault was
  THIS, not the rule: the host computed the chain's effective claims once, when the batch held no
  verified evidence, and Refresh reloaded only the list — so the expanded row kept asking without
  `declaration_path` until a browser reload. Declaring on the variant "fixed" it only because
  declaring triggers the host's recomputation. Evidence changes the basis; the host must be told.
- 2026-10-05 (0.14.0): attributes are RETIRED, never deleted. `DELETE /admin/rbac/attributes/{id}`
  sets `removed_at` on any origin (the old rule, "only manual rows can go", left a typo key that
  sync discovered once in the matrix forever); `POST …/restore` clears it. Permission rows are
  KEPT, so restore returns exactly the governance the key had; while retired the engine ignores them
  (`RbacEngine(attribute_model=…)` — without it an older binding keeps enforcing, safe but untidy),
  `fan_out_role` skips them, and sync neither re-registers nor fans out a retired key even if it is
  still in the data — it reports `retired_in_data` instead. Registering a retired key by hand is a
  restore, not a 409. The screen hides retired rows behind "Show retired (N)".
- 2026-10-05 (0.14.0): **`ensure_rbac_columns`** — the first additive schema step. Both apps create
  their schema with `create_all`, which never ALTERs, and neither has an Alembic revision, so a
  column a mixin gains later is missing on every installation that already has data (the pilot).
  `ADDITIVE_COLUMNS` is replayed at every boot with `ADD COLUMN IF NOT EXISTS`; append, never edit.
  Every app calls it right after `create_all`. A breaking shape still goes through `reset_rbac_tables`.

- 2026-12-15 (0.19.0): **code checks, and a first clean-up.** ruff and vulture (backend),
  eslint and knip (front end) run in CI (`.github/workflows/ci.yml`) and block; only the
  complexity findings report without blocking, until `make_rbac_router` is split.
  - Removed because no service called them: `IdentityClient.list_roles`,
    `RbacEngine.assert_active_role`, `scoping._true`; in the AttrsEditor model `findNode` and
    `moveChild`; the `react-dom` dependency, which the library never imports.
  - A library's public names look unused from inside it. `backend/vulture_allowlist.py` lists
    them, each with the service that uses it — a name no service uses does not go there.
  - Backend and front end now carry the same version again (the backend was at 0.15.0 while
    the tags stood at 0.14.7, so a build from a service's pin failed: `retire_roles` missing).
- 2026-12-18: **`make_rbac_router` in parts** (it was one function of 440 lines, complexity 60).
  `_Mounting` holds what one mounted router works with (the service's models, its gate, its hooks);
  each handler's work is a plain function taking it (`_create_role`, `_register_attribute`,
  `_sync_attrs`, `_grant_role`, `_revoke_role`, …); small builders register the routes, in the same
  order, under the same names. Nothing changes for a service: the routes and OpenAPI that dpp-app,
  m-dpp-app and m-dpp-identity mount are byte-identical before and after. The handlers had no
  tests that ran them: `tests/test_rbac_admin_flow.py` (12 tests, written against the old function
  first) runs every endpoint against a real PostgreSQL, where `TEST_DATABASE_URL` names one — CI
  has a `postgres` service for it; without the variable they are skipped. CI now FAILS on a
  function over the limits.
- 2026-12-18: **the four front-end files over 500 lines are in parts.** `AttrsEditor.tsx` (842)
  → the editor (tree state, what a change means) plus `ViewRows.tsx`, `EditRows.tsx`,
  `ImportModal.tsx`, `TypeChangeModal.tsx`, `CopyJsonButton.tsx`, `values.tsx`, `types.ts`.
  `Tests.tsx` (644) → the screen and its `useTestList` hook plus `TestFilters.tsx` (the filters
  are ONE state object now, `NO_FILTERS` is "clear"), `TestsTable.tsx`, `TestModals.tsx`.
  `Rbac.tsx` → one file per tab and `rbacSource.ts`. `FibreTaxonomy.tsx` → the screen,
  `FibreNodeEditor.tsx`, `FibreNodeModal.tsx`, `fibreTree.ts` (the pure helpers). What the
  library exports is unchanged. Checked by rendering the Tests, Access control and Fibre screens
  with the old and the new code as two demo users and comparing the HTML step by step:
  identical. Still over a limit, reported by lint and left for later: the bodies of
  `AttributesPanel`, `NodeEditor`, `OrganisationDetail`, `UsersAndLinks` and `Declarations`.

## Open questions
- Whether any mdpp data is non-public (decides how much read-RBAC mdpp needs).
- ~~One organisation per user, or several.~~ **Resolved 2026-09-20: several.**
- ~~How two services agree which organisation is which.~~ **Dissolved 2026-09-21:** there is one
  organisation table, in m-dpp-identity, so there is nothing to agree about.
