import { useEffect, useState } from "react";
import type { ApiKey, ApiKeyCreated } from "../api/types";
import { Button } from "../design/Button";
import { Chip } from "../design/Chip";
import { LabelledInput, LabelledSelect } from "../design/Field";
import { Modal } from "../design/Modal";
import { Notice } from "../design/Notice";
import { errorMessage, useAsync } from "../hooks/useAsync";
import { apiKeysText } from "../i18n/bundles/apiKeys";
import { common } from "../i18n/bundles/common";
import { useT } from "../i18n/translate";
import { useIdentity } from "../identity/context";
import s from "./Organisations.module.css";

/**
 * Keys a SYSTEM uses to act for this organisation through the API.
 *
 * A person signs in; a stock system cannot, so its organisation's administrator
 * issues it a key. The key holds the organisation's rights and nothing more.
 * It is shown once, when created — the server keeps only a hash — and is
 * revoked, never edited. Rendered only for someone who may administer the
 * organisation: unlike the signing keys, even the list is not public.
 */
export function OrganisationApiKeys({ organisationId }: { organisationId: string }) {
  const t = useT(apiKeysText);
  const api = useIdentity();
  const keys = useAsync(() => api.listApiKeys(organisationId), [api, organisationId]);
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState<ApiKeyCreated | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function revoke(k: ApiKey) {
    if (!window.confirm(t("confirmRevoke", { name: k.name }))) return;
    setErr(null);
    try {
      await api.revokeApiKey(organisationId, k.id);
      await keys.reload();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  const day = (iso: string) => new Date(iso).toLocaleDateString(t.locale);
  const rows = keys.data ?? [];
  return (
    <div className={s.section}>
      <div className={s.sectionTitle}>{t("title")}</div>
      <span className="mdpp-xs mdpp-muted">{t("intro")}</span>
      {(err || keys.error) && <Notice tone="error">{err ?? keys.error}</Notice>}
      {rows.length === 0 && !keys.loading && !keys.error && <span className="mdpp-faint">{t("none")}</span>}
      {rows.map((k) => (
        <div key={k.id} className={s.keyRow}>
          <span className={s.keyKid}>{k.name}</span>
          <code className="mdpp-xs mdpp-muted">{k.prefix}…</code>
          <Chip tone={k.state === "active" ? "ok" : "warn"}>{t(`state_${k.state}`)}</Chip>
          <Chip>{t(k.read_only ? "readOnly" : "readWrite")}</Chip>
          {k.state === "active" && k.expires_at && <span className="mdpp-xs mdpp-muted">{t("expires", { date: day(k.expires_at) })}</span>}
          <span className="mdpp-xs mdpp-muted">{k.last_used_at ? t("lastUsed", { date: day(k.last_used_at) }) : t("neverUsed")}</span>
          {k.created_by && <span className="mdpp-xs mdpp-muted">{t("createdBy", { who: k.created_by })}</span>}
          {k.state === "active" && (
            <Button size="sm" variant="danger" onClick={() => void revoke(k)}>{t("revoke")}</Button>
          )}
        </div>
      ))}
      <div>
        <Button size="sm" onClick={() => setAdding(true)}>{t("add")}</Button>
      </div>
      <AddApiKeyModal
        open={adding}
        organisationId={organisationId}
        onClose={() => setAdding(false)}
        onDone={async (k) => { setAdding(false); setCreated(k); await keys.reload(); }}
      />
      <CreatedModal created={created} onClose={() => setCreated(null)} />
    </div>
  );
}

function AddApiKeyModal({ open, organisationId, onClose, onDone }: {
  open: boolean; organisationId: string; onClose: () => void; onDone: (k: ApiKeyCreated) => Promise<void>;
}) {
  const t = useT(apiKeysText);
  const tc = useT(common);
  const api = useIdentity();
  const [name, setName] = useState("");
  const [readOnly, setReadOnly] = useState("false");
  const [days, setDays] = useState("365");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setName("");
      setReadOnly("false");
      setDays("365");
      setErr(null);
    }
  }, [open]);
  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      await onDone(await api.createApiKey(organisationId, { name: name.trim(), read_only: readOnly === "true", expires_in_days: Number(days) }));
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
      title={t("addTitle")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
          <Button variant="primary" disabled={busy || !name.trim()} onClick={submit}>{t("addSubmit")}</Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <LabelledInput label={t("nameLabel")} value={name} onChange={(e) => setName(e.target.value)} hint={t("nameHint")} placeholder="ERP export" autoFocus />
      <LabelledSelect
        label={t("access")}
        value={readOnly}
        onChange={(e) => setReadOnly(e.target.value)}
        hint={t(readOnly === "true" ? "accessHint_true" : "accessHint_false")}
        options={[{ value: "false", label: t("readWrite") }, { value: "true", label: t("readOnly") }]}
      />
      <LabelledSelect
        label={t("validFor")}
        value={days}
        onChange={(e) => setDays(e.target.value)}
        options={[
          { value: "30", label: t("days30") },
          { value: "90", label: t("days90") },
          { value: "365", label: t("days365") },
          { value: "730", label: t("days730") },
        ]}
      />
    </Modal>
  );
}

/** The one moment the key exists outside the system that will use it. */
function CreatedModal({ created, onClose }: { created: ApiKeyCreated | null; onClose: () => void }) {
  const t = useT(apiKeysText);
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [created]);
  return (
    <Modal
      open={created !== null}
      onClose={onClose}
      title={t("createdTitle")}
      footer={<Button variant="primary" onClick={onClose}>{t("done")}</Button>}
    >
      <Notice tone="warn">{t("createdIntro")}</Notice>
      <textarea className={s.keyInput} rows={2} readOnly value={created?.token ?? ""} onFocus={(e) => e.currentTarget.select()} spellCheck={false} aria-label={t("createdTitle")} />
      <div>
        <Button size="sm" onClick={() => void navigator.clipboard?.writeText(created?.token ?? "").then(() => setCopied(true))}>
          {copied ? t("copied") : t("copy")}
        </Button>
      </div>
      <span className="mdpp-xs mdpp-muted">{t("usage")}</span>
      <code className="mdpp-xs">Authorization: Bearer {created?.prefix}…</code>
    </Modal>
  );
}
