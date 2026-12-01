import { useEffect, useState } from "react";
import { useIdentity } from "../identity/context";
import { usePrincipal } from "../api/principal";
import type { Member } from "../api/types";
import { Button } from "../design/Button";
import { Card, CardBody, CardHeader } from "../design/Card";
import { Chip } from "../design/Chip";
import { EmptyState } from "../design/EmptyState";
import { Field, LabelledInput } from "../design/Field";
import { Modal } from "../design/Modal";
import { Notice } from "../design/Notice";
import { DataTable } from "../design/Table";
import { Toggle } from "../design/Toggle";
import { errorMessage, useAsync } from "../hooks/useAsync";
import { common } from "../i18n/bundles/common";
import { members as members_ } from "../i18n/bundles/members";
import { useT } from "../i18n/translate";
import s from "./UsersAndLinks.module.css";

/**
 * The people of ONE organisation — the one being acted for — managed by its
 * own administrator.
 *
 * A platform administrator decides who exists on the platform (Users & links).
 * An organisation's administrator decides who, of those people, works for them:
 * add someone by the address they know them by, say whether they may administer
 * too, and remove them. Nothing outside the organisation is shown, and nobody
 * is let onto the platform from here.
 */
export function Members() {
  const t = useT(members_);
  const tc = useT(common);
  const api = useIdentity();
  const { principal, refresh: refreshPrincipal } = usePrincipal();
  const orgId = principal?.organisation?.id ?? null;
  const orgName = principal?.organisation?.name ?? t("yourOrganisation");
  const members = useAsync(() => api.listMembers(), [api, orgId]);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Yourself, here, is the access you are using: the service refuses to remove
  // it or to withdraw your own admin flag, so the controls say so up front.
  const isSelf = (m: Member) => principal?.sub != null && principal.sub === m.subject.sub;
  const SELF = t("self");

  async function run(fn: () => Promise<unknown>) {
    setErr(null);
    try {
      await fn();
      await members.reload();
      await refreshPrincipal();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  async function remove(m: Member) {
    const who = m.subject.display_name || m.subject.email || m.subject.sub;
    if (!window.confirm(t("confirmRemove", { who, org: orgName }))) return;
    await run(() => api.deleteMembership(m.membership_id));
  }

  return (
    <>
      {(err || members.error) && <Notice tone="error">{err ?? members.error}</Notice>}
      <Card>
        <CardHeader
          title={t("title", { org: orgName })}
          subtitle={t("subtitle")}
          actions={<Button variant="primary" size="sm" onClick={() => setAdding(true)}>{t("addMember")}</Button>}
        />
        <CardBody flush>
          <DataTable
            rows={members.data ?? []}
            rowKey={(m) => m.membership_id}
            empty={<EmptyState title={t("empty")} />}
            columns={[
              {
                key: "who",
                header: t("who"),
                render: (m) => (
                  <div className={s.sub}>
                    <strong>{m.subject.display_name || m.subject.email || m.subject.sub}</strong>
                    <span className={s.subId}>{m.subject.email ?? m.subject.sub}</span>
                  </div>
                ),
              },
              {
                key: "state",
                header: "",
                render: (m) =>
                  m.subject.active === false ? (
                    <Chip title={t("deactivatedHint")}>{t("deactivated")}</Chip>
                  ) : m.subject.has_account === false ? (
                    <span className="mdpp-faint">{t("notSignedInYet")}</span>
                  ) : null,
              },
              {
                key: "admin",
                header: t("administrator"),
                render: (m) => (
                  <span title={isSelf(m) && m.is_org_admin ? SELF : t("administratorHint")}>
                    <Toggle
                      checked={m.is_org_admin}
                      disabled={isSelf(m) && m.is_org_admin}
                      onChange={(v) => void run(() => api.setMembershipOrgAdmin(m.membership_id, v))}
                      label={m.is_org_admin ? tc("yes") : tc("no")}
                    />
                  </span>
                ),
              },
              {
                key: "actions",
                header: "",
                align: "right",
                render: (m) => (
                  <Button size="sm" variant="danger" disabled={isSelf(m)} title={isSelf(m) ? SELF : t("removeFrom", { org: orgName })} onClick={() => void remove(m)}>
                    {tc("remove")}
                  </Button>
                ),
              },
            ]}
          />
        </CardBody>
      </Card>
      <AddMemberModal open={adding} orgName={orgName} onClose={() => setAdding(false)} onDone={async () => { setAdding(false); await members.reload(); }} />
    </>
  );
}

function AddMemberModal({ open, orgName, onClose, onDone }: { open: boolean; orgName: string; onClose: () => void; onDone: () => Promise<void> }) {
  const t = useT(members_);
  const tc = useT(common);
  const api = useIdentity();
  const [email, setEmail] = useState("");
  const [isOrgAdmin, setIsOrgAdmin] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setEmail("");
      setIsOrgAdmin(false);
      setErr(null);
    }
  }, [open]);
  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      await api.addMember(email.trim(), isOrgAdmin);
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
      title={t("addTitle", { org: orgName })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
          <Button variant="primary" disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim())} onClick={submit}>{t("addSubmit")}</Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <Notice tone="info">
        {t.rich("addInfo")}
      </Notice>
      <LabelledInput label={t("email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("emailPlaceholder")} autoFocus />
      <Field label={t("mayAdminister")}>
        <Toggle checked={isOrgAdmin} onChange={setIsOrgAdmin} label={isOrgAdmin ? tc("yes") : tc("no")} />
      </Field>
    </Modal>
  );
}
