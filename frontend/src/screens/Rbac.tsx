import { ReactNode, createContext, useContext, useEffect, useMemo, useState } from "react";
import type { RbacApi } from "../api/client";
import { useApi } from "../api/context";
import { usePrincipal } from "../api/principal";
import { GOVERNING_ROLES } from "../api/types";
import type { AttrPermission, ResourceAction, ResourcePermission, Role, RbacAttribute } from "../api/types";
import { useIdentity } from "../identity/context";
import { Button } from "../design/Button";
import { Card, CardBody, CardHeader } from "../design/Card";
import { Chip, Tag } from "../design/Chip";
import { EmptyState } from "../design/EmptyState";
import { LabelledInput, Select } from "../design/Field";
import { Modal } from "../design/Modal";
import { Notice } from "../design/Notice";
import { SegmentedControl } from "../design/SegmentedControl";
import { DataTable, Table } from "../design/Table";
import { Toggle } from "../design/Toggle";
import { errorMessage, useAsync } from "../hooks/useAsync";
import { common } from "../i18n/bundles/common";
import { rbac } from "../i18n/bundles/rbac";
import { useT } from "../i18n/translate";
import s from "./Rbac.module.css";

type Tab = "roles" | "attributes" | "resources";
type SourceKey = "app" | "identity";

/**
 * Which service's matrices are being edited.
 *
 * Attribute and resource permissions are **per entity type, and therefore per
 * service**: dpp governs `products`, mdpp governs `declarations` and `tests`,
 * and m-dpp-identity governs `organisations`, `subjects` and `rbac`. There is no
 * one table to show, so the screen asks which.
 *
 * **Roles are not part of that split.** They live in identity and nowhere else,
 * so the Roles tab always talks to identity whichever source is selected — the
 * same role list is what every service's columns are rendered from.
 */
const RbacSourceCtx = createContext<RbacApi | null>(null);

function useRbacApi(): RbacApi {
  const api = useContext(RbacSourceCtx);
  if (!api) throw new Error("useRbacApi: only valid inside <Rbac>");
  return api;
}

export interface RbacProps {
  initialTab?: Tab;
  /** The resource type the host's policy uses for the access-control surface itself. */
  resourceType?: string;
  /** What to call the host app in the source switch, e.g. "dpp-app". Default: "This app", in the reader's language. */
  appLabel?: ReactNode;
}

/** Roles (dynamic data), attribute visibility per entity type, resource access. Every
 *  column here is rendered from the fetched roles — nothing is hardcoded. Reading the
 *  matrices needs `read` on `resourceType`; changing them needs `create`/`update`/`delete`. */
export function Rbac({ initialTab = "attributes", resourceType = "rbac", appLabel }: RbacProps) {
  const t = useT(rbac);
  const app = useApi();
  const identity = useIdentity();
  const { can } = usePrincipal();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [source, setSource] = useState<SourceKey>("app");
  // Roles come from identity whatever the selected source is.
  const roles = useAsync(() => identity.listRoles(), [identity]);
  const activeRoles = useMemo(() => (roles.data ?? []).filter((r) => r.active), [roles.data]);
  const sourceApi = source === "identity" ? identity : app;

  if (!can(resourceType, "read")) {
    return (
      <Card>
        <CardBody>
          <EmptyState title={t("notVisibleTitle")} description={t("notVisibleDescription", { resourceType })} />
        </CardBody>
      </Card>
    );
  }
  const perms = { create: can(resourceType, "create"), update: can(resourceType, "update"), delete: can(resourceType, "delete") };

  return (
    <RbacSourceCtx.Provider value={sourceApi}>
      <div className={s.toolbar}>
        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "attributes", label: t("tabAttributes") },
            { value: "resources", label: t("tabResources") },
            { value: "roles", label: t("tabRoles"), count: roles.data?.length },
          ]}
        />
        {tab !== "roles" && (
          <SegmentedControl<SourceKey>
            value={source}
            onChange={setSource}
            options={[
              { value: "app", label: appLabel ?? t("thisApp") },
              { value: "identity", label: t("identity") },
            ]}
          />
        )}
      </div>
      {roles.error && <Notice tone="error">{roles.error}</Notice>}
      {!perms.update && <Notice tone="info">{t("readOnly")}</Notice>}
      {tab !== "roles" && source === "identity" && (
        <Notice tone="info">{t.rich("editingIdentity")}</Notice>
      )}
      {tab === "roles" && <RolesPanel roles={roles.data ?? []} onChanged={roles.reload} perms={perms} />}
      {tab === "attributes" && <AttributesPanel key={source} roles={activeRoles} perms={perms} />}
      {tab === "resources" && <ResourcesPanel key={source} roles={activeRoles} perms={perms} />}
    </RbacSourceCtx.Provider>
  );
}

// ---------------------------------------------------------------- roles

type Perms = { create: boolean; update: boolean; delete: boolean };

function RolesPanel({ roles, onChanged, perms }: { roles: Role[]; onChanged: () => Promise<void>; perms: Perms }) {
  const t = useT(rbac);
  // Roles are defined in identity, not per app.
  const api = useIdentity();
  const { refresh } = usePrincipal();
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function toggle(r: Role, active: boolean) {
    setErr(null);
    try {
      await api.updateRole(r.name, { active });
      await onChanged();
      await refresh();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  return (
    <Card>
      <CardHeader
        title={t("rolesTitle")}
        subtitle={t("rolesSubtitle")}
        actions={
          perms.create && (
            <Button variant="primary" size="sm" onClick={() => setAdding(true)}>
              {t("addRole")}
            </Button>
          )
        }
      />
      <CardBody flush>
        {err && (
          <div style={{ padding: 12 }}>
            <Notice tone="error">{err}</Notice>
          </div>
        )}
        <DataTable
          rows={roles}
          rowKey={(r) => r.name}
          empty={<EmptyState compact title={t("noRoles")} />}
          columns={[
            { key: "name", header: t("name"), render: (r) => <Tag>{r.name}</Tag> },
            { key: "label", header: t("label"), render: (r) => <strong>{r.label}</strong> },
            { key: "desc", header: t("description"), render: (r) => <span className={s.desc}>{r.description}</span> },
            { key: "status", header: t("status"), render: (r) => (r.active ? <Chip tone="ok" dot>{t("active")}</Chip> : <Chip>{t("inactive")}</Chip>) },
            {
              key: "toggle",
              header: "",
              align: "right",
              render: (r) => (
                <Toggle
                  checked={r.active}
                  // a governing role cannot be deactivated: it would lock everyone out at once
                  disabled={!perms.update || (r.active && GOVERNING_ROLES.has(r.name))}
                  title={r.active && GOVERNING_ROLES.has(r.name) ? t("governingRoleLocked") : undefined}
                  onChange={(v) => toggle(r, v)}
                  label={r.active ? t("deactivate") : t("activate")}
                />
              ),
            },
          ]}
        />
      </CardBody>
      <AddRoleModal open={adding} onClose={() => setAdding(false)} onAdded={async () => { setAdding(false); await onChanged(); }} />
    </Card>
  );
}

function AddRoleModal({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => Promise<void> }) {
  const t = useT(rbac);
  const tc = useT(common);
  const api = useIdentity();
  const [name, setName] = useState("");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setName("");
      setLabel("");
      setDescription("");
      setErr(null);
    }
  }, [open]);
  const valid = /^[a-z][a-z0-9_]{1,63}$/.test(name);
  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      await api.createRole({ name, label: label.trim() || undefined, description: description.trim() });
      await onAdded();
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
      title={t("addRoleTitle")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
          <Button variant="primary" disabled={busy || !valid} onClick={submit}>{tc("add")}</Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <LabelledInput label={t("name")} mono value={name} onChange={(e) => setName(e.target.value.trim())} placeholder="snake_case" hint={t("roleNameHint")} error={name && !valid ? t("roleNameInvalid") : undefined} autoFocus />
      <LabelledInput label={t("label")} value={label} onChange={(e) => setLabel(e.target.value)} />
      <LabelledInput label={t("description")} value={description} onChange={(e) => setDescription(e.target.value)} />
    </Modal>
  );
}

// ---------------------------------------------------------------- attribute visibility

type Access = "none" | "read" | "rw";
const toAccess = (p: AttrPermission): Access => (p.can_write ? "rw" : p.can_read ? "read" : "none");
const fromAccess = (a: Access) => ({ can_read: a !== "none", can_write: a === "rw" });

function AttributesPanel({ roles, perms }: { roles: Role[]; perms: Perms }) {
  const t = useT(rbac);
  const tc = useT(common);
  const api = useRbacApi();
  const { refresh } = usePrincipal();
  const entityTypes = useAsync(() => api.listEntityTypes(), [api]);
  const [entityType, setEntityType] = useState<string>("");
  useEffect(() => {
    if (!entityType && entityTypes.data?.length) setEntityType(entityTypes.data[0]);
  }, [entityTypes.data, entityType]);

  // retired ones come along and are split out here: one fetch, one toggle
  const attributes = useAsync(() => (entityType ? api.listAttributes(entityType, { includeRemoved: true }) : Promise.resolve([])), [api, entityType]);
  const [showRetired, setShowRetired] = useState(false);
  const active = useMemo(() => (attributes.data ?? []).filter((a) => !a.removed_at), [attributes.data]);
  const retired = useMemo(() => (attributes.data ?? []).filter((a) => a.removed_at), [attributes.data]);
  const rows = showRetired ? [...active, ...retired] : active;
  const permissions = useAsync(() => (entityType ? api.listAttrPermissions(entityType) : Promise.resolve([])), [api, entityType]);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const permIndex = useMemo(() => {
    const m = new Map<string, AttrPermission>();
    for (const p of permissions.data ?? []) m.set(`${p.attr_key}::${p.role_name}`, p);
    return m;
  }, [permissions.data]);

  async function setAccess(p: AttrPermission, a: Access) {
    setErr(null);
    setBusyKey(p.id);
    try {
      const updated = await api.updateAttrPermission(p.id, fromAccess(a));
      permissions.setData((prev) => (prev ?? []).map((x) => (x.id === updated.id ? updated : x)));
      await refresh();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusyKey(null);
    }
  }

  async function reloadAll() {
    await Promise.all([attributes.reload(), permissions.reload()]);
  }

  async function sync() {
    setErr(null);
    try {
      const r = await api.syncAttrs();
      await reloadAll();
      setErr(null);
      setInfo(
        t("syncResult", { discovered: r.discovered, registered: r.registered, inserted: r.inserted }) +
          (r.retired_in_data ? ` ${t.n("syncRetired", r.retired_in_data)}` : ""),
      );
    } catch (e) {
      setErr(errorMessage(e));
    }
  }
  const [info, setInfo] = useState<string | null>(null);

  async function retireAttr(a: RbacAttribute) {
    if (
      !window.confirm(
        t("confirmRetire", { key: a.attr_key }),
      )
    )
      return;
    setErr(null);
    try {
      await api.deleteAttribute(a.id);
      await reloadAll();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  async function restoreAttr(a: RbacAttribute) {
    setErr(null);
    try {
      await api.restoreAttribute(a.id);
      await reloadAll();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  return (
    <Card>
      <CardHeader
        title={t("attributesTitle")}
        subtitle={t("attributesSubtitle")}
        actions={
          <>
            {entityTypes.data && entityTypes.data.length > 0 && (
              <SegmentedControl size="sm" value={entityType} onChange={setEntityType} options={entityTypes.data.map((et) => ({ value: et, label: et }))} aria-label={t("entityType")} />
            )}
            {retired.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setShowRetired((v) => !v)} title={t("retiredToggleHint")}>
                {t(showRetired ? "hideRetired" : "showRetired", { count: retired.length })}
              </Button>
            )}
            {perms.create && (
              <Button size="sm" onClick={sync} title={t("syncHint")}>
                {t("sync")}
              </Button>
            )}
            {perms.create && (
              <Button size="sm" variant="primary" disabled={!entityType} onClick={() => setAdding(true)}>
                {t("addAttribute")}
              </Button>
            )}
          </>
        }
      />
      <CardBody flush>
        {(err || info) && (
          <div style={{ padding: 12 }}>
            {err ? <Notice tone="error">{err}</Notice> : <Notice tone="ok">{info}</Notice>}
          </div>
        )}
        {roles.length === 0 ? (
          <EmptyState compact title={t("noActiveRoles")} description={t("noActiveRolesDescription")} />
        ) : rows.length === 0 ? (
          <EmptyState compact title={attributes.loading ? tc("loading") : entityType ? t("noAttributesFor", { entityType }) : t("noAttributesForThisType")} description={retired.length ? t("allRetired", { count: retired.length }) : t("noAttributesDescription")} />
        ) : (
          <Table compact stickyHeader maxHeight="calc(100vh - 280px)" className={s.matrix}>
            <thead>
              <tr>
                <th>{t("attribute")}</th>
                {roles.map((r) => (
                  <th key={r.name} title={r.description}>
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className={a.removed_at ? s.retiredRow : undefined}>
                  <td>
                    <span className={s.attrKey}>
                      <span className={a.removed_at ? s.retiredKey : undefined}>{a.attr_key}</span>
                      <span className={s.origin} title={a.origin === "manual" ? t("originManual") : t("originDiscovered")}>
                        {a.origin}
                      </span>
                      {a.removed_at ? (
                        <>
                          <span className={s.retiredTag} title={t("retiredAt", { when: new Date(a.removed_at).toLocaleString(t.locale) })}>{t("retired")}</span>
                          {perms.update && (
                            <button type="button" className={s.restoreAttr} onClick={() => restoreAttr(a)} title={t("restoreHint")}>
                              {t("restore")}
                            </button>
                          )}
                        </>
                      ) : (
                        perms.delete && (
                          <button type="button" className={s.removeAttr} onClick={() => retireAttr(a)} aria-label={t("retireAria", { key: a.attr_key })} title={t("retireHint")}>
                            ×
                          </button>
                        )
                      )}
                    </span>
                    {a.description && <div className={s.desc}>{a.description}</div>}
                  </td>
                  {roles.map((r) => {
                    const p = permIndex.get(`${a.attr_key}::${r.name}`);
                    if (!p) return <td key={r.name} className={s.none}>—</td>;
                    const acc = toAccess(p);
                    return (
                      <td key={r.name}>
                        <Select
                          size_="sm"
                          className={[s.cell, s[acc]].join(" ")}
                          value={acc}
                          disabled={busyKey === p.id || !perms.update || !!a.removed_at}
                          onChange={(e) => setAccess(p, e.target.value as Access)}
                          aria-label={t("cellAria", { key: a.attr_key, role: r.label })}
                          options={[
                            { value: "none", label: t("accessNone") },
                            { value: "read", label: t("accessRead") },
                            { value: "rw", label: t("accessReadWrite") },
                          ]}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </CardBody>
      <AddAttributeModal open={adding} entityType={entityType} onClose={() => setAdding(false)} onAdded={async () => { setAdding(false); await reloadAll(); }} />
    </Card>
  );
}

function AddAttributeModal({ open, entityType, onClose, onAdded }: { open: boolean; entityType: string; onClose: () => void; onAdded: () => Promise<void> }) {
  const t = useT(rbac);
  const tc = useT(common);
  const api = useRbacApi();
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setKey("");
      setDescription("");
      setErr(null);
    }
  }, [open]);
  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      await api.createAttribute({ entity_type: entityType, attr_key: key.trim(), description: description.trim() });
      await onAdded();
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
      title={t("registerAttributeTitle", { entityType })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
          <Button variant="primary" disabled={busy || !key.trim()} onClick={submit}>{t("register")}</Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <LabelledInput label={t("attributeKey")} mono value={key} onChange={(e) => setKey(e.target.value)} placeholder={t("attributeKeyPlaceholder")} hint={t("attributeKeyHint")} autoFocus />
      <LabelledInput label={t("description")} value={description} onChange={(e) => setDescription(e.target.value)} />
    </Modal>
  );
}

// ---------------------------------------------------------------- resource access

const ACTIONS: ResourceAction[] = ["list", "read", "create", "update", "delete"];

function ResourcesPanel({ roles, perms }: { roles: Role[]; perms: Perms }) {
  const t = useT(rbac);
  const tc = useT(common);
  const api = useRbacApi();
  const { refresh } = usePrincipal();
  const resPerms = useAsync(() => api.listResourcePermissions(), [api]);
  const [err, setErr] = useState<string | null>(null);
  const resourceTypes = useMemo(() => Array.from(new Set((resPerms.data ?? []).map((p) => p.resource_type))).sort(), [resPerms.data]);

  async function set(p: ResourcePermission, action: ResourceAction, v: boolean) {
    setErr(null);
    try {
      const updated = await api.updateResourcePermission(p.id, { [`can_${action}`]: v });
      resPerms.setData((prev) => (prev ?? []).map((x) => (x.id === updated.id ? updated : x)));
      await refresh();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  return (
    <div className="mdpp-stack" style={{ gap: 16 }}>
      {err && <Notice tone="error">{err}</Notice>}
      {resourceTypes.length === 0 && <Card><CardBody><EmptyState compact title={resPerms.loading ? tc("loading") : t("noResourcePermissions")} /></CardBody></Card>}
      {resourceTypes.map((rt) => (
        <Card key={rt}>
          <CardHeader title={rt} subtitle={t("resourceSubtitle")} />
          <CardBody flush>
            <Table compact stickyHeader maxHeight="calc(100vh - 280px)" className={s.matrix}>
              <thead>
                <tr>
                  <th>{t("role")}</th>
                  {ACTIONS.map((a) => (
                    <th key={a}>{a}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {roles.map((r) => {
                  const p = (resPerms.data ?? []).find((x) => x.resource_type === rt && x.role_name === r.name);
                  return (
                    <tr key={r.name}>
                      <td>
                        <strong>{r.label}</strong> <span className="mdpp-faint mdpp-xs">{r.name}</span>
                      </td>
                      {ACTIONS.map((a) => (
                        <td key={a}>
                          {p ? (
                            <label className={s.check}>
                              <input type="checkbox" checked={p[`can_${a}`]} disabled={!perms.update} onChange={(e) => set(p, a, e.target.checked)} aria-label={t("resourceCellAria", { role: r.label, action: a, resourceType: rt })} />
                            </label>
                          ) : (
                            <span className={s.none} title={t("noRow")}>—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
