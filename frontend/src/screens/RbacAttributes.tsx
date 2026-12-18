import { useEffect, useMemo, useState } from "react";
import { usePrincipal } from "../api/principal";
import type { AttrPermission, Role, RbacAttribute } from "../api/types";
import { Button } from "../design/Button";
import { Card, CardBody, CardHeader } from "../design/Card";
import { EmptyState } from "../design/EmptyState";
import { LabelledInput, Select } from "../design/Field";
import { Modal } from "../design/Modal";
import { Notice } from "../design/Notice";
import { SegmentedControl } from "../design/SegmentedControl";
import { Table } from "../design/Table";
import { errorMessage, useAsync } from "../hooks/useAsync";
import { common } from "../i18n/bundles/common";
import { rbac } from "../i18n/bundles/rbac";
import { useT } from "../i18n/translate";
import s from "./Rbac.module.css";
import { Perms, useRbacApi } from "./rbacSource";

type Access = "none" | "read" | "rw";
const toAccess = (p: AttrPermission): Access => (p.can_write ? "rw" : p.can_read ? "read" : "none");
const fromAccess = (a: Access) => ({ can_read: a !== "none", can_write: a === "rw" });

export function AttributesPanel({ roles, perms }: { roles: Role[]; perms: Perms }) {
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
