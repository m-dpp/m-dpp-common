import { useEffect, useState } from "react";
import { usePrincipal } from "../api/principal";
import { GOVERNING_ROLES } from "../api/types";
import type { Role } from "../api/types";
import { useIdentity } from "../identity/context";
import { Button } from "../design/Button";
import { Card, CardBody, CardHeader } from "../design/Card";
import { Chip, Tag } from "../design/Chip";
import { EmptyState } from "../design/EmptyState";
import { LabelledInput } from "../design/Field";
import { Modal } from "../design/Modal";
import { Notice } from "../design/Notice";
import { DataTable } from "../design/Table";
import { Toggle } from "../design/Toggle";
import { errorMessage } from "../hooks/useAsync";
import { common } from "../i18n/bundles/common";
import { rbac } from "../i18n/bundles/rbac";
import { useT } from "../i18n/translate";
import s from "./Rbac.module.css";
import { Perms } from "./rbacSource";

export function RolesPanel({ roles, onChanged, perms }: { roles: Role[]; onChanged: () => Promise<void>; perms: Perms }) {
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
