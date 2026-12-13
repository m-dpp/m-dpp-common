import { useEffect, useMemo, useState } from "react";
import { useIdentity } from "../identity/context";
import { usePrincipal } from "../api/principal";
import { GOVERNING_ROLES } from "../api/types";
import type { Organisation, Role } from "../api/types";
import { AttrsEditor } from "../components/AttrsEditor/AttrsEditor";
import { attrsPatch } from "../components/attrsPatch";
import { RoleChips } from "../components/RoleChips";
import { Button } from "../design/Button";
import { Card, CardBody, CardFooter, CardHeader } from "../design/Card";
import { Chip, Tag } from "../design/Chip";
import { EmptyState } from "../design/EmptyState";
import { Field, Input, LabelledInput, Select } from "../design/Field";
import { Modal } from "../design/Modal";
import { Notice } from "../design/Notice";
import { DataTable } from "../design/Table";
import { Toggle } from "../design/Toggle";
import { errorMessage, useAsync } from "../hooks/useAsync";
import { common } from "../i18n/bundles/common";
import { organisations as organisationsText } from "../i18n/bundles/organisations";
import { useT } from "../i18n/translate";
import { OrganisationApiKeys } from "./OrganisationApiKeys";
import { OrganisationKeys } from "./OrganisationKeys";
import s from "./Organisations.module.css";

/** Identifier schemes an organisation may (optionally) carry, stored in `attrs[scheme]`. */
export const IDENTIFIER_SCHEMES = [
  { value: "gln", label: "GLN" },
  { value: "lei", label: "LEI" },
  { value: "did", label: "DID" },
  // The Dutch Chamber of Commerce registration number: what a small Dutch
  // company has when it has neither a GS1 membership nor an LEI.
  { value: "kvk", label: "KVK" },
] as const;
type Scheme = (typeof IDENTIFIER_SCHEMES)[number]["value"];
const SCHEME_KEYS: string[] = IDENTIFIER_SCHEMES.map((x) => x.value);

export function organisationIdentifier(org: Organisation): { scheme: Scheme; value: string } | null {
  const attrs = (org.attrs ?? {}) as Record<string, unknown>;
  for (const { value } of IDENTIFIER_SCHEMES) {
    const v = attrs[value];
    if (typeof v === "string" && v) return { scheme: value, value: v };
  }
  return null;
}

export interface OrganisationsProps {
  /** The resource type name the host's RBAC policy uses for organisations. */
  resourceType?: string;
  /** Assigning roles to an organisation changes authority, so it is gated on this type. */
  rolesResourceType?: string;
  /** Preselect an organisation. */
  initialSelectedId?: string | null;
}

export function Organisations({ resourceType = "organisations", rolesResourceType = "rbac", initialSelectedId = null }: OrganisationsProps) {
  const t = useT(organisationsText);
  const tc = useT(common);
  const api = useIdentity();
  const { can, refresh: refreshPrincipal } = usePrincipal();
  const orgs = useAsync(() => api.listOrganisations({ includeRemoved: true }), [api]);
  const roles = useAsync(() => api.listRoles(), [api]);
  const orgRoles = useAsync(() => api.listOrganisationRoles(), [api]);
  const subjects = useAsync(() => api.listSubjects(), [api]);

  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [creating, setCreating] = useState(false);

  const selected = useMemo(() => orgs.data?.find((o) => o.id === selectedId) ?? null, [orgs.data, selectedId]);
  const rolesOf = (orgId: string) => (orgRoles.data ?? []).filter((r) => r.organisation_id === orgId);
  // ANY membership, not just a subject's first: a consultant who works for two
  // brands is linked to both, and counting only the first hid one of them.
  const linkedUsers = (orgId: string) =>
    (subjects.data ?? []).filter((x) => x.memberships.some((m) => m.organisation?.id === orgId)).length;

  const reloadAll = async () => {
    await Promise.all([orgs.reload(), orgRoles.reload(), subjects.reload()]);
    await refreshPrincipal();
  };

  const listError = orgs.error || roles.error || orgRoles.error;

  return (
    <div className={[s.grid, selected ? s.withDetail : ""].join(" ")}>
      <Card>
        <CardHeader
          title={t("title")}
          subtitle={orgs.data ? `${orgs.data.length}` : undefined}
          actions={
            can(resourceType, "create") && (
              <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
                {t("newOrganisation")}
              </Button>
            )
          }
        />
        <CardBody flush>
          {listError && (
            <div style={{ padding: 12 }}>
              <Notice tone="error">{listError}</Notice>
            </div>
          )}
          <DataTable
            rows={orgs.data ?? []}
            rowKey={(o) => o.id}
            selectedKey={selectedId}
            onRowClick={(o) => setSelectedId(o.id === selectedId ? null : o.id)}
            empty={<EmptyState compact title={orgs.loading ? tc("loading") : t("empty")} description={t("emptyDescription")} />}
            columns={[
              {
                key: "name",
                header: t("name"),
                render: (o) => (
                  <span className={["mdpp-row", o.removed_at ? s.inactive : ""].join(" ")}>
                    <strong>{o.name}</strong>
                    {o.is_platform && (
                      <Chip tone="accent" title={t("platformHint")}>
                        {t("platform")}
                      </Chip>
                    )}
                    {o.removed_at && <Chip tone="warn">{t("inactive")}</Chip>}
                  </span>
                ),
              },
              { key: "roles", header: t("roles"), render: (o) => <RoleChips names={rolesOf(o.id).map((r) => r.role_name)} roles={roles.data} /> },
              {
                key: "identifier",
                header: t("identifier"),
                render: (o) => {
                  const id = organisationIdentifier(o);
                  return id ? (
                    <span className="mdpp-row">
                      <Tag>{id.scheme.toUpperCase()}</Tag>
                      <code>{id.value}</code>
                    </span>
                  ) : (
                    <span className="mdpp-faint">{tc("none")}</span>
                  );
                },
              },
              { key: "users", header: t("linkedUsers"), align: "right", render: (o) => <span className="mdpp-muted">{linkedUsers(o.id)}</span> },
              {
                key: "action",
                header: "",
                align: "right",
                render: (o) => (
                  <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelectedId(o.id); }}>
                    {t("open")}
                  </Button>
                ),
              },
            ]}
          />
        </CardBody>
      </Card>

      {selected && (
        <OrganisationDetail
          key={selected.id}
          org={selected}
          roles={roles.data ?? []}
          assignments={rolesOf(selected.id)}
          linkedUsers={linkedUsers(selected.id)}
          canUpdate={can(resourceType, "update")}
          canDelete={can(resourceType, "delete")}
          canAssignRoles={can(rolesResourceType, "create") && can(rolesResourceType, "delete")}
          onClose={() => setSelectedId(null)}
          onChanged={reloadAll}
        />
      )}

      <CreateOrganisationModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={async (o) => {
          setCreating(false);
          await reloadAll();
          setSelectedId(o.id);
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------- detail

interface DetailProps {
  org: Organisation;
  roles: Role[];
  assignments: { id: string; role_name: string }[];
  linkedUsers: number;
  canUpdate: boolean;
  canDelete: boolean;
  canAssignRoles: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

function OrganisationDetail({ org, roles, assignments, linkedUsers, canUpdate, canDelete, canAssignRoles, onClose, onChanged }: DetailProps) {
  const t = useT(organisationsText);
  const tc = useT(common);
  const api = useIdentity();
  // Deactivating the organisation you act through makes your next request
  // anonymous. The identity service refuses it; the button says so first.
  const { principal } = usePrincipal();
  const acting = principal?.organisation?.id === org.id;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(org.name);
  const initialId = organisationIdentifier(org);
  const [scheme, setScheme] = useState<Scheme | "">(initialId?.scheme ?? "");
  const [identifier, setIdentifier] = useState(initialId?.value ?? "");
  const [attrs, setAttrs] = useState<Record<string, unknown>>((org.attrs ?? {}) as Record<string, unknown>);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [roleToAdd, setRoleToAdd] = useState("");

  useEffect(() => {
    if (!editing) {
      setName(org.name);
      const id = organisationIdentifier(org);
      setScheme(id?.scheme ?? "");
      setIdentifier(id?.value ?? "");
      setAttrs((org.attrs ?? {}) as Record<string, unknown>);
    }
  }, [org, editing]);

  const active = org.removed_at === null;
  const held = assignments.map((a) => a.role_name);
  const addable = roles.filter((r) => r.active && !held.includes(r.name));

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const next: Record<string, unknown> = { ...attrs };
      for (const k of SCHEME_KEYS) delete next[k];
      if (scheme && identifier.trim()) next[scheme] = identifier.trim();
      const patch = attrsPatch(org.attrs, next);
      const body: { name?: string; attrs?: Record<string, unknown> } = {};
      if (name.trim() && name.trim() !== org.name) body.name = name.trim();
      if (Object.keys(patch).length) body.attrs = patch;
      if (Object.keys(body).length) await api.updateOrganisation(org.id, body);
      setEditing(false);
      await onChanged();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      await onChanged();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title={org.name}
        subtitle={active ? undefined : t("inactive")}
        actions={
          <>
            {canUpdate && (
              <Toggle
                checked={active}
                disabled={busy}
                label={active ? t("toggleActive") : t("toggleInactive")}
                onChange={(v) => run(() => api.updateOrganisation(org.id, { active: v }))}
                title={t("toggleHint")}
              />
            )}
            {canUpdate && !editing && active && (
              <Button size="sm" onClick={() => setEditing(true)}>
                {tc("edit")}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={onClose} aria-label={tc("close")}>
              ×
            </Button>
          </>
        }
      />
      <CardBody className="mdpp-stack" style={{ gap: 18 }}>
        {err && <Notice tone="error">{err}</Notice>}

        {editing ? (
          <div className={s.form}>
            <LabelledInput label={t("name")} value={name} onChange={(e) => setName(e.target.value)} required />
            <Field label={t("identifier")} hint={t("identifierHintEdit")}>
              <div className={s.two}>
                <Select value={scheme} onChange={(e) => setScheme(e.target.value as Scheme | "")} options={[{ value: "", label: tc("none") }, ...IDENTIFIER_SCHEMES.map((x) => ({ value: x.value, label: x.label }))]} />
                <Input mono value={identifier} disabled={!scheme} placeholder={scheme === "gln" ? t("placeholderGln") : scheme === "lei" ? t("placeholderLei") : scheme === "did" ? "did:method:…" : scheme === "kvk" ? t("placeholderKvk") : ""} onChange={(e) => setIdentifier(e.target.value)} />
              </div>
            </Field>
          </div>
        ) : (
          <div className={s.kv}>
            <span className={s.k}>{t("identifier")}</span>
            <span>
              {initialId ? (
                <span className="mdpp-row">
                  <Tag>{initialId.scheme.toUpperCase()}</Tag>
                  <code>{initialId.value}</code>
                </span>
              ) : (
                <span className="mdpp-faint">{tc("none")}</span>
              )}
            </span>
            <span className={s.k}>{t("linkedUsers")}</span>
            <span>{linkedUsers}</span>
            <span className={s.k}>{t("internalId")}</span>
            <code className="mdpp-muted">{org.id}</code>
          </div>
        )}

        <div className={s.section}>
          <div className={s.sectionTitle}>{t("roles")}</div>
          <div className={s.roleRow}>
            {held.length === 0 && <span className="mdpp-faint">{t("noRoles")}</span>}
            {assignments.map((a) => (
              // the platform organisation keeps the roles it is administered
              // with — identity refuses the revocation, so no cross is offered
              <Tag
                key={a.id}
                onRemove={canAssignRoles && editing && !(org.is_platform && GOVERNING_ROLES.has(a.role_name)) ? () => run(() => api.removeOrganisationRole(a.id)) : undefined}
                removeLabel={t("removeRole", { role: a.role_name })}
                title={org.is_platform && GOVERNING_ROLES.has(a.role_name) ? t("platformKeepsRole") : undefined}
              >
                {roles.find((r) => r.name === a.role_name)?.label ?? a.role_name}
              </Tag>
            ))}
            {canAssignRoles && editing && addable.length > 0 && (
              <span className="mdpp-row">
                <Select size_="sm" value={roleToAdd} onChange={(e) => setRoleToAdd(e.target.value)} placeholder={t("addRole")} options={addable.map((r) => ({ value: r.name, label: r.label }))} />
                <Button size="sm" disabled={!roleToAdd || busy} onClick={() => run(() => api.addOrganisationRole(org.id, roleToAdd)).then(() => setRoleToAdd(""))}>
                  {tc("add")}
                </Button>
              </span>
            )}
          </div>
          {editing && canAssignRoles && <span className="mdpp-xs mdpp-muted">{t("roleChangesImmediate")}</span>}
          {editing && !canAssignRoles && <span className="mdpp-xs mdpp-muted">{t("onlyPlatformAdmin")}</span>}
        </div>

        <OrganisationKeys organisationId={org.id} canEdit={canUpdate && active} />

        {/* secrets, so only for whoever administers this organisation — and the
            platform organisation has none: governing is done by people */}
        {canUpdate && active && !org.is_platform && <OrganisationApiKeys organisationId={org.id} />}

        <div className={s.section}>
          <div className={s.sectionTitle}>{t("attributes")}</div>
          <AttrsEditor
            mode={editing ? "edit" : "view"}
            value={attrs}
            hiddenKeys={SCHEME_KEYS}
            onChange={(v) => setAttrs(v)}
            emptyText={editing ? t("noAttributesEdit") : t("noAttributes")}
          />
        </div>
      </CardBody>
      {editing && (
        <CardFooter>
          {canDelete && (
            <Button
              variant="danger"
              size="sm"
              disabled={busy || acting}
              title={acting ? t("cannotDeactivateActing") : undefined}
              onClick={() => run(() => api.removeOrganisation(org.id)).then(() => setEditing(false))}
              style={{ marginRight: "auto" }}
            >
              {t("deactivate")}
            </Button>
          )}
          <Button variant="ghost" disabled={busy} onClick={() => setEditing(false)}>
            {tc("cancel")}
          </Button>
          <Button variant="primary" disabled={busy || !name.trim()} onClick={save}>
            {tc("save")}
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- create

function CreateOrganisationModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (o: Organisation) => Promise<void> }) {
  const t = useT(organisationsText);
  const tc = useT(common);
  const api = useIdentity();
  const [name, setName] = useState("");
  const [scheme, setScheme] = useState<Scheme | "">("");
  const [identifier, setIdentifier] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setScheme("");
      setIdentifier("");
      setErr(null);
    }
  }, [open]);

  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      const attrs: Record<string, unknown> = {};
      if (scheme && identifier.trim()) attrs[scheme] = identifier.trim();
      const o = await api.createOrganisation({
        name: name.trim(),
        attrs: Object.keys(attrs).length ? attrs : null,
      });
      await onCreated(o);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("createTitle")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tc("cancel")}
          </Button>
          <Button variant="primary" disabled={busy || !name.trim()} onClick={submit}>
            {t("create")}
          </Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <LabelledInput label={t("name")} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      <Field label={t("identifier")} hint={t("identifierHintCreate")}>
        <div className={s.two}>
          <Select value={scheme} onChange={(e) => setScheme(e.target.value as Scheme | "")} options={[{ value: "", label: tc("none") }, ...IDENTIFIER_SCHEMES.map((x) => ({ value: x.value, label: x.label }))]} />
          <Input mono value={identifier} disabled={!scheme} onChange={(e) => setIdentifier(e.target.value)} />
        </div>
      </Field>
    </Modal>
  );
}
