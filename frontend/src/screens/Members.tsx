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
  const api = useIdentity();
  const { principal, refresh: refreshPrincipal } = usePrincipal();
  const orgId = principal?.organisation?.id ?? null;
  const orgName = principal?.organisation?.name ?? "your organisation";
  const members = useAsync(() => api.listMembers(), [api, orgId]);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Yourself, here, is the access you are using: the service refuses to remove
  // it or to withdraw your own admin flag, so the controls say so up front.
  const isSelf = (m: Member) => principal?.sub != null && principal.sub === m.subject.sub;
  const SELF = "This is the access you are using — ask another administrator.";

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
    if (!window.confirm(`Remove ${who} from ${orgName}?\n\nThey can no longer act for ${orgName}. Their account, and any other organisation they work for, is untouched.`)) return;
    await run(() => api.deleteMembership(m.membership_id));
  }

  return (
    <>
      {(err || members.error) && <Notice tone="error">{err ?? members.error}</Notice>}
      <Card>
        <CardHeader
          title={`Members of ${orgName}`}
          subtitle="The people who may act for this organisation"
          actions={<Button variant="primary" size="sm" onClick={() => setAdding(true)}>＋ Add a member</Button>}
        />
        <CardBody flush>
          <DataTable
            rows={members.data ?? []}
            rowKey={(m) => m.membership_id}
            empty={<EmptyState title="No members yet" />}
            columns={[
              {
                key: "who",
                header: "Who",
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
                    <Chip title="Switched off by a platform administrator">deactivated</Chip>
                  ) : m.subject.has_account === false ? (
                    <span className="mdpp-faint">not signed in yet</span>
                  ) : null,
              },
              {
                key: "admin",
                header: "Administrator",
                render: (m) => (
                  <span title={isSelf(m) && m.is_org_admin ? SELF : "May manage this organisation's members and its record"}>
                    <Toggle
                      checked={m.is_org_admin}
                      disabled={isSelf(m) && m.is_org_admin}
                      onChange={(v) => void run(() => api.setMembershipOrgAdmin(m.membership_id, v))}
                      label={m.is_org_admin ? "Yes" : "No"}
                    />
                  </span>
                ),
              },
              {
                key: "actions",
                header: "",
                align: "right",
                render: (m) => (
                  <Button size="sm" variant="danger" disabled={isSelf(m)} title={isSelf(m) ? SELF : `Remove from ${orgName}`} onClick={() => void remove(m)}>
                    Remove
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
      title={`Add a member to ${orgName}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim())} onClick={submit}>Add member</Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <Notice tone="info">
        The person must already have access to the platform. Someone new first chooses <strong>Request access</strong> and
        is accepted by a platform administrator; after that you can add them here.
      </Notice>
      <LabelledInput label="Email address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@organisation.example" autoFocus />
      <Field label="May administer this organisation">
        <Toggle checked={isOrgAdmin} onChange={setIsOrgAdmin} label={isOrgAdmin ? "Yes" : "No"} />
      </Field>
    </Modal>
  );
}
