import { useEffect, useState } from "react";
import type { OrganisationKey } from "../api/types";
import { Button } from "../design/Button";
import { Chip } from "../design/Chip";
import { Field, LabelledInput, LabelledSelect } from "../design/Field";
import { Modal } from "../design/Modal";
import { Notice } from "../design/Notice";
import { errorMessage, useAsync } from "../hooks/useAsync";
import { common } from "../i18n/bundles/common";
import { keysText } from "../i18n/bundles/keys";
import { useT } from "../i18n/translate";
import { useIdentity } from "../identity/context";
import s from "./Organisations.module.css";

/**
 * The public keys an organisation signs with.
 *
 * Only public keys are ever shown or entered here: the private half stays with
 * the organisation, which is the whole point — a signature is then something
 * only it could have made. Keys are rotated, never edited: registering a new
 * one does not retire the old, and revoking marks a key rather than removing
 * it, so a signature made last year can still be checked.
 */
export function OrganisationKeys({ organisationId, canEdit }: { organisationId: string; canEdit: boolean }) {
  const t = useT(keysText);
  const api = useIdentity();
  const keys = useAsync(() => api.listKeys(organisationId), [api, organisationId]);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function revoke(k: OrganisationKey) {
    if (!window.confirm(t("confirmRevoke", { kid: k.kid }))) return;
    setErr(null);
    try {
      await api.revokeKey(organisationId, k.kid);
      await keys.reload();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  const rows = keys.data ?? [];
  return (
    <div className={s.section}>
      <div className={s.sectionTitle}>{t("title")}</div>
      <span className="mdpp-xs mdpp-muted">{t("intro")}</span>
      {(err || keys.error) && <Notice tone="error">{err ?? keys.error}</Notice>}
      {rows.length === 0 && !keys.loading && <span className="mdpp-faint">{t("none")}</span>}
      {rows.map((k) => (
        <div key={k.id} className={s.keyRow}>
          <code className={s.keyKid}>{k.kid}</code>
          <span className="mdpp-xs mdpp-muted">{k.algorithm}</span>
          {k.revoked_at ? (
            <Chip tone="warn">{t("revoked", { date: new Date(k.revoked_at).toLocaleDateString(t.locale) })}</Chip>
          ) : (
            <Chip tone="ok">{t("active")}</Chip>
          )}
          <span className="mdpp-xs mdpp-muted">{new Date(k.created_at).toLocaleDateString(t.locale)}</span>
          <CopyKey text={k.public_key} />
          {canEdit && !k.revoked_at && (
            <Button size="sm" variant="danger" title={t("revokeHint")} onClick={() => void revoke(k)}>
              {t("revoke")}
            </Button>
          )}
        </div>
      ))}
      {canEdit && (
        <div>
          <Button size="sm" onClick={() => setAdding(true)}>{t("add")}</Button>
        </div>
      )}
      <AddKeyModal
        open={adding}
        organisationId={organisationId}
        onClose={() => setAdding(false)}
        onDone={async () => { setAdding(false); await keys.reload(); }}
      />
    </div>
  );
}

function CopyKey({ text }: { text: string }) {
  const t = useT(keysText);
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={s.keyCopy}
      title={text}
      onClick={() => void navigator.clipboard?.writeText(text).then(() => { setDone(true); window.setTimeout(() => setDone(false), 1500); })}
    >
      {done ? t("copied") : t("copy")}
    </button>
  );
}

function AddKeyModal({ open, organisationId, onClose, onDone }: { open: boolean; organisationId: string; onClose: () => void; onDone: () => Promise<void> }) {
  const t = useT(keysText);
  const tc = useT(common);
  const api = useIdentity();
  const [kid, setKid] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [algorithm, setAlgorithm] = useState("Ed25519");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setKid("");
      setPublicKey("");
      setAlgorithm("Ed25519");
      setErr(null);
    }
  }, [open]);
  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      await api.addKey(organisationId, { kid: kid.trim(), public_key: publicKey.trim(), algorithm });
      await onDone();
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
          <Button variant="primary" disabled={busy || !kid.trim() || !publicKey.trim()} onClick={submit}>{t("addSubmit")}</Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <LabelledInput label={t("kidLabel")} value={kid} onChange={(e) => setKid(e.target.value)} hint={t("kidHint")} placeholder="lab-2026-a" autoFocus />
      <LabelledSelect label={t("algorithm")} value={algorithm} onChange={(e) => setAlgorithm(e.target.value)} options={[{ value: "Ed25519", label: "Ed25519 (EdDSA)" }, { value: "ES256", label: "ES256 (ECDSA P-256)" }]} />
      <Field label={t("publicKey")} hint={t("publicKeyHint")}>
        <textarea className={s.keyInput} rows={5} value={publicKey} onChange={(e) => setPublicKey(e.target.value)} spellCheck={false} placeholder="-----BEGIN PUBLIC KEY-----" />
      </Field>
    </Modal>
  );
}
