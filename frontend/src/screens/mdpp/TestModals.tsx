import { useState } from "react";
import { usePrincipal } from "../../api/principal";
import { Button } from "../../design/Button";
import { Chip } from "../../design/Chip";
import { LabelledInput, LabelledSelect } from "../../design/Field";
import { Modal } from "../../design/Modal";
import { Notice } from "../../design/Notice";
import { errorMessage } from "../../hooks/useAsync";
import { useOrganisationsWithRole } from "../../hooks/useOrganisationsWithRole";
import { common } from "../../i18n/bundles/common";
import { testsText } from "../../i18n/bundles/tests";
import { useT } from "../../i18n/translate";
import { useMdpp } from "../../mdpp/context";
import type { TestListItem } from "../../mdpp/types";
import s from "./mdpp.module.css";
import { ROLE } from "../../api/roles";

// ── withdraw ─────────────────────────────────────────────────────────────

/**
 * Withdrawing a test — the correction for "that was the wrong ticket".
 *
 * It is a **soft delete**: the row and any result already pulled are kept, and
 * simply stop being live evidence. Deleting outright would erase the fact that
 * a test was once registered and compared, which is the sort of thing a
 * passport exists to remember; a withdrawn test can also be explained, which a
 * missing one cannot.
 */
export function WithdrawTestModal({
  test,
  onClose,
  onDone,
}: {
  test: TestListItem;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const tx = useT(testsText);
  const tc = useT(common);
  const mdpp = useMdpp();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      await mdpp.withdrawTest(test.gs1_path, test.id, reason.trim() || undefined);
      await onDone();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={tx("withdrawThisTest")}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
          <Button variant="danger" disabled={busy} onClick={submit}>
            {busy ? tx("withdrawing") : tx("withdrawTest")}
          </Button>
        </>
      }
    >
      <div className={s.detailGrid}>
        <Notice tone="info">
          {tx.rich("withdrawKept")}
        </Notice>
        <div className={s.versionRow}>
          <span>
            <strong>{test.ticket_number}</strong>
            <span className={s.sub}> {tx("atLaboratory", { laboratory: test.laboratory_name ?? test.laboratory_id })}</span>
          </span>
          <Chip tone={test.status === "completed" ? "ok" : "neutral"}>{tx(`status_${test.status}`)}</Chip>
        </div>
        <LabelledInput
          label={tx("reason")}
          placeholder={tx("reasonPlaceholder")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          hint={tx("reasonHint")}
        />
        {err && <Notice tone="error">{err}</Notice>}
      </div>
    </Modal>
  );
}

// ── register ─────────────────────────────────────────────────────────────

export interface RegisterTestProps {
  /** The identifier the test is registered on. */
  gs1Path: string;
  /** Called after a successful registration. */
  onRegistered?: () => void | Promise<void>;
  label?: string;
  /** The RBAC resource type tests are gated on in the host's policy. */
  resourceType?: string;
}

/**
 * Just the "register a test" action — the button and its modal, without the
 * list. A host that already shows the tests (dpp-app's Molecular tab gathers
 * them per level) mounts this instead of a second copy of the table.
 */
export function RegisterTest({ gs1Path, onRegistered, label, resourceType = "tests" }: RegisterTestProps) {
  const tx = useT(testsText);
  const { can } = usePrincipal();
  const [open, setOpen] = useState(false);
  const { organisations: labs } = useOrganisationsWithRole(ROLE.LABORATORY);
  if (!can(resourceType, "create")) return null;
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>{label ?? tx("registerTestHere")}</Button>
      {open && (
        <RegisterTestModal
          gs1Path={gs1Path}
          labs={labs}
          onClose={() => setOpen(false)}
          onSaved={async () => { setOpen(false); await onRegistered?.(); }}
        />
      )}
    </>
  );
}

export function RegisterTestModal({
  gs1Path,
  labs,
  onClose,
  onSaved,
}: {
  /** Fixed when the screen is path-scoped; otherwise the starting value of an
   *  editable field, so an admin can register against any identifier. */
  gs1Path: string;
  labs: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const tx = useT(testsText);
  const tc = useT(common);
  const mdpp = useMdpp();
  const [path, setPath] = useState(gs1Path);
  const pathFixed = Boolean(gs1Path);
  const [laboratoryId, setLaboratoryId] = useState("");
  const [ticket, setTicket] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await mdpp.registerTest(path.trim(), { laboratory_id: laboratoryId, ticket_number: ticket.trim() });
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={tx("registerATest")}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
          <Button onClick={save} disabled={saving || !laboratoryId || !ticket.trim() || !path.trim()}>
            {saving ? tx("registering") : tx("registerTest")}
          </Button>
        </>
      }
    >
      <div className={s.detailGrid}>
        <Notice tone="info">
          {tx.rich("registerInfo")}
        </Notice>
        <LabelledInput
          label={tx("gs1Path")}
          value={path}
          readOnly={pathFixed}
          onChange={(e) => setPath(e.target.value)}
          placeholder="01/08718036001015/10/LOT-2026-BB-001"
          hint={pathFixed ? undefined : tx("gs1PathHint")}
        />
        <LabelledSelect label={tx("laboratory")} value={laboratoryId} onChange={(e) => setLaboratoryId(e.target.value)}>
          <option value="">{tx("selectLaboratory")}</option>
          {labs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </LabelledSelect>
        <LabelledInput
          label={tx("ticket")}
          placeholder="LAB-2026-0001"
          value={ticket}
          onChange={(e) => setTicket(e.target.value)}
          hint={tx("ticketHint")}
        />
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Modal>
  );
}
