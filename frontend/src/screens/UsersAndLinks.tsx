import { useEffect, useState } from "react";
import { useIdentity } from "../identity/context";
import { usePrincipal } from "../api/principal";
import type { JoinRequest, Subject } from "../api/types";
import { RoleChips } from "../components/RoleChips";
import { Button } from "../design/Button";
import { Card, CardBody, CardHeader } from "../design/Card";
import { Chip } from "../design/Chip";
import { EmptyState } from "../design/EmptyState";
import { Field, LabelledInput, LabelledSelect } from "../design/Field";
import { Modal } from "../design/Modal";
import { Notice } from "../design/Notice";
import { DataTable } from "../design/Table";
import { Toggle } from "../design/Toggle";
import { errorMessage, useAsync } from "../hooks/useAsync";
import s from "./UsersAndLinks.module.css";

/**
 * The people of this installation: who is waiting to be let in, who is in, and
 * which organisations each may act for.
 *
 * Everything about a person is managed HERE and never in the identity
 * provider's console: accepting or rejecting a request, linking organisations,
 * deactivating, removing. The parts of those that live at the provider — an
 * account disabled or deleted — are done for the administrator by m-dpp-identity.
 *
 * A person may act for several organisations, one at a time; their authority is
 * that organisation's roles, never a mix.
 */
export interface UsersAndLinksProps {
  /** The resource type the host's policy uses for subjects and memberships. */
  resourceType?: string;
}

export function UsersAndLinks({ resourceType = "subjects" }: UsersAndLinksProps) {
  const api = useIdentity();
  const { refresh: refreshPrincipal, principal, can } = usePrincipal();
  const mayCreate = can(resourceType, "create");
  const mayDelete = can(resourceType, "delete");
  const mayUpdate = can(resourceType, "update");
  const subjects = useAsync(() => api.listSubjects(), [api]);
  // the queue: people with an account and no access yet
  const requests = useAsync(() => api.listJoinRequests(), [api]);
  const [accepting, setAccepting] = useState<JoinRequest | null>(null);
  const orgs = useAsync(() => api.listOrganisations(), [api]);
  const roles = useAsync(() => api.listRoles(), [api]);

  const [creating, setCreating] = useState(false);
  const [linking, setLinking] = useState<Subject | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // What would lock you out is refused by the identity service; the controls
  // say so up front rather than letting the click fail. Your own subject can
  // never be deleted; the membership you are ACTING through cannot be unlinked.
  // A secondary membership of your own still can — it is not the access in use.
  const isSelf = (x: Subject) => principal?.sub != null && principal.sub === x.sub;
  const actingOrgId = principal?.organisation?.id ?? null;
  const SELF_DELETE = "You cannot delete yourself — it would remove the access you are using. Ask another administrator.";
  const SELF_UNLINK = "You cannot unlink yourself from the organisation you are acting as — it is the access you are using. Ask another administrator.";

  async function changed() {
    await Promise.all([subjects.reload(), requests.reload()]);
    await refreshPrincipal();
  }

  async function reject(r: JoinRequest) {
    if (
      !window.confirm(
        `Reject the request from ${r.email}?\n\nTheir account is deleted. Nothing about them is kept; if this is a mistake they can register again.`,
      )
    )
      return;
    await run(() => api.rejectJoinRequest(r.id));
  }

  async function remove(x: Subject) {
    if (
      !window.confirm(
        `Remove ${x.display_name || x.sub}?\n\nTheir memberships go with them${x.has_account ? ", and their sign-in account is deleted" : ""}. This cannot be undone — to switch someone off for a while, deactivate them instead.`,
      )
    )
      return;
    await run(() => api.deleteSubject(x.id));
  }

  async function run(fn: () => Promise<unknown>) {
    setErr(null);
    try {
      await fn();
      await changed();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  return (
    <>
      {(err || subjects.error) && <Notice tone="error">{err ?? subjects.error}</Notice>}

      {/* Shown only when somebody is waiting: an empty queue is not news. */}
      {(requests.data?.length ?? 0) > 0 && (
        <Card>
          <CardHeader
            title="Requests to join"
            subtitle={`${requests.data!.length} waiting — each registered and confirmed their email address`}
          />
          <CardBody flush>
            <DataTable
              rows={requests.data ?? []}
              rowKey={(r) => r.id}
              columns={[
                {
                  key: "who",
                  header: "Who",
                  render: (r) => (
                    <div className={s.sub}>
                      <strong>{r.name || r.email}</strong>
                      <span className={s.subId}>{r.email}</span>
                    </div>
                  ),
                },
                {
                  key: "when",
                  header: "Asked",
                  render: (r) => <span className="mdpp-muted">{r.requested_at ? new Date(r.requested_at).toLocaleString() : "—"}</span>,
                },
                {
                  key: "actions",
                  header: "",
                  align: "right",
                  render: (r) => (
                    <div className={s.actions}>
                      {mayCreate && (
                        <Button size="sm" variant="primary" onClick={() => setAccepting(r)}>
                          Accept…
                        </Button>
                      )}
                      {mayDelete && (
                        <Button size="sm" variant="danger" onClick={() => void reject(r)} title="Their account is deleted">
                          Reject
                        </Button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader
          title="Users & links"
          subtitle={subjects.data ? `${subjects.data.length} people` : undefined}
          actions={
            mayCreate && (
              <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
                ＋ Invite someone
              </Button>
            )
          }
        />
        <CardBody flush>
          <DataTable
            rows={subjects.data ?? []}
            rowKey={(x) => x.id}
            empty={<EmptyState compact title={subjects.loading ? "Loading…" : "Nobody yet"} description="People appear here when you accept their request to join, or invite them by email address." />}
            columns={[
              {
                key: "subject",
                header: "Person",
                render: (x) => (
                  <div className={s.sub}>
                    <span className="mdpp-row">
                      <strong>{x.display_name || x.sub}</strong>
                      {principal?.sub === x.sub && <Chip tone="accent">you</Chip>}
                      {x.active === false && <Chip tone="warn" title="Cannot use the application until reactivated">deactivated</Chip>}
                      {x.active !== false && x.has_account === false && (
                        <Chip title="Invited, and has not signed in yet. They get in by registering with this email address.">not signed in yet</Chip>
                      )}
                    </span>
                    <span className={s.subId}>{x.email || x.sub}</span>
                  </div>
                ),
              },
              {
                key: "org",
                header: "Member of",
                render: (x) =>
                  x.memberships.length === 0 ? (
                    <span className="mdpp-faint">no organisation yet</span>
                  ) : (
                    <div className={s.memberships}>
                      {x.memberships.map((m) => (
                        <span key={m.id} className={s.membership}>
                          <span>{m.organisation?.name ?? "—"}</span>
                          {mayUpdate ? (
                            <button
                              type="button"
                              className={m.is_org_admin ? s.adminOn : s.adminOff}
                              disabled={m.is_org_admin && isSelf(x) && m.organisation?.id === actingOrgId}
                              title={
                                m.is_org_admin
                                  ? `Administers ${m.organisation?.name ?? "this organisation"} — click to make them an ordinary member`
                                  : `Click to let them administer ${m.organisation?.name ?? "this organisation"}`
                              }
                              onClick={() => run(() => api.setMembershipOrgAdmin(m.id, !m.is_org_admin))}
                            >
                              {m.is_org_admin ? "org admin" : "make admin"}
                            </button>
                          ) : (
                            m.is_org_admin && <Chip tone="accent" title="May manage this organisation">org admin</Chip>
                          )}
                          {mayDelete && (
                            <button
                              type="button"
                              className={s.unlink}
                              disabled={isSelf(x) && m.organisation?.id === actingOrgId}
                              title={isSelf(x) && m.organisation?.id === actingOrgId ? SELF_UNLINK : `Unlink from ${m.organisation?.name ?? "this organisation"}`}
                              onClick={() => run(() => api.deleteMembership(m.id))}
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  ),
              },
              {
                key: "roles",
                header: "Roles, per organisation",
                render: (x) =>
                  x.memberships.length === 0 ? (
                    <span className="mdpp-faint">—</span>
                  ) : (
                    <div className={s.memberships}>
                      {x.memberships.map((m) => (
                        <span key={m.id} className={s.membership}>
                          <RoleChips
                            names={m.roles}
                            roles={roles.data}
                            emptyText="organisation has no roles"
                          />
                        </span>
                      ))}
                    </div>
                  ),
              },
              {
                key: "actions",
                header: "",
                align: "right",
                render: (x) =>
                  mayCreate || mayDelete ? (
                    <div className={s.actions}>
                      {mayCreate && (
                        <Button size="sm" onClick={() => setLinking(x)}>
                          {x.memberships.length ? "Add organisation" : "Link"}
                        </Button>
                      )}
                      {mayDelete && (
                        <Button
                          size="sm"
                          disabled={isSelf(x)}
                          onClick={() => run(() => api.setSubjectActive(x.id, x.active === false))}
                          title={
                            isSelf(x)
                              ? "You cannot deactivate yourself — it would remove the access you are using."
                              : x.active === false
                                ? "Let them use the application again, with the memberships they had"
                                : "Switch them off: they keep their memberships and cannot sign in until reactivated"
                          }
                        >
                          {x.active === false ? "Reactivate" : "Deactivate"}
                        </Button>
                      )}
                      {mayDelete && (
                        <Button size="sm" variant="danger" disabled={isSelf(x)} onClick={() => void remove(x)} title={isSelf(x) ? SELF_DELETE : "Remove this person and their sign-in account"}>
                          Remove
                        </Button>
                      )}
                    </div>
                  ) : (
                    <span className="mdpp-faint mdpp-xs">read-only</span>
                  ),
              },
            ]}
          />
        </CardBody>
      </Card>

      <AcceptModal
        request={accepting}
        organisations={orgs.data ?? []}
        onClose={() => setAccepting(null)}
        onDone={async () => { setAccepting(null); await changed(); }}
      />
      <CreateSubjectModal open={creating} onClose={() => setCreating(false)} onCreated={async () => { setCreating(false); await changed(); }} />
      <LinkModal
        subject={linking}
        organisations={orgs.data ?? []}
        onClose={() => setLinking(null)}
        onDone={async () => { setLinking(null); await changed(); }}
      />
    </>
  );
}

function CreateSubjectModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => Promise<void> }) {
  const api = useIdentity();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setName("");
      setEmail("");
      setErr(null);
    }
  }, [open]);
  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      // the handle IS the email address: it is what the person will confirm when
      // they register, and that confirmation is what lets them in
      await api.createSubject({ sub: email.trim(), display_name: name.trim() || null, email: email.trim() });
      await onCreated();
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
      title="Invite someone"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim())} onClick={submit}>Invite</Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <Notice tone="info">
        No mail is sent. Tell them to open the application and choose <strong>Request access</strong>: when they
        register with this address and confirm it, they are in straight away — no approval needed, because you
        have already given it.
      </Notice>
      <LabelledInput label="Email address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@organisation.example" autoFocus />
      <LabelledInput label="Name" value={name} onChange={(e) => setName(e.target.value)} hint="Optional — taken from their account when they first sign in." />
    </Modal>
  );
}

function LinkModal({ subject, organisations, onClose, onDone }: { subject: Subject | null; organisations: { id: string; name: string }[]; onClose: () => void; onDone: () => Promise<void> }) {
  const api = useIdentity();
  const [orgId, setOrgId] = useState("");
  const [isOrgAdmin, setIsOrgAdmin] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setOrgId("");
    setIsOrgAdmin(false);
    setErr(null);
  }, [subject]);

  // Organisations this subject is NOT already a member of. Adding a membership
  // no longer replaces anything — a subject may act for several.
  const already = new Set((subject?.memberships ?? []).map((m) => m.organisation?.id));
  const available = organisations.filter((o) => !already.has(o.id));

  async function submit() {
    if (!subject) return;
    setBusy(true);
    setErr(null);
    try {
      await api.createMembership(subject.id, orgId, isOrgAdmin);
      await onDone();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open={subject !== null}
      onClose={onClose}
      title={`Add an organisation for ${subject?.display_name || subject?.sub || ""}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !orgId} onClick={submit}>Add organisation</Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <LabelledSelect
        label="Organisation"
        value={orgId}
        onChange={(e) => setOrgId(e.target.value)}
        placeholder="Choose…"
        options={available.map((o) => ({ value: o.id, label: o.name }))}
        hint="When acting for this organisation, the subject holds exactly its roles — never a mix of several."
      />
      <Field
        label="May administer this organisation"
        hint="Manage its members and edit its own record. Scoped to this organisation only; it is not a platform-wide power."
      >
        <Toggle checked={isOrgAdmin} onChange={setIsOrgAdmin} label={isOrgAdmin ? "Yes" : "No"} />
      </Field>
      {(subject?.memberships.length ?? 0) > 0 && (
        <Notice tone="info">
          This subject already acts for{" "}
          {subject!.memberships.map((m) => m.organisation?.name).filter(Boolean).join(", ")}. Adding
          another does not replace it — they choose which one they are acting for, one at a time.
        </Notice>
      )}
    </Modal>
  );
}


/**
 * Accepting a request: the person becomes one of this installation's people,
 * acting for the organisations chosen here.
 *
 * The request itself names no organisation, on purpose — who someone works for
 * is not theirs to state. Accepting with none chosen is allowed: they are then
 * known and linked to nothing, and are told so until someone links them.
 */
function AcceptModal({ request, organisations, onClose, onDone }: { request: JoinRequest | null; organisations: { id: string; name: string; is_platform?: boolean }[]; onClose: () => void; onDone: () => Promise<void> }) {
  const api = useIdentity();
  // organisation id → whether they administer it; absent = not a member
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setChosen({});
    setErr(null);
  }, [request]);

  const count = Object.keys(chosen).length;
  const toggle = (id: string, on: boolean) =>
    setChosen((prev) => {
      const next = { ...prev };
      if (on) next[id] = false;
      else delete next[id];
      return next;
    });

  async function submit() {
    if (!request) return;
    setBusy(true);
    setErr(null);
    try {
      await api.acceptJoinRequest(
        request.id,
        Object.entries(chosen).map(([organisation_id, is_org_admin]) => ({ organisation_id, is_org_admin })),
      );
      await onDone();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={request !== null}
      onClose={onClose}
      title={`Accept ${request?.name || request?.email || ""}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={submit}>
            {count === 0 ? "Accept without an organisation" : `Accept for ${count} organisation${count === 1 ? "" : "s"}`}
          </Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <div className={s.subId}>{request?.email}</div>
      <Field
        label="Which organisations do they work for?"
        hint="When acting for one of them, they hold exactly that organisation's roles — never a mix of several."
      >
        <div className={s.orgChoices}>
          {organisations.length === 0 && <span className="mdpp-faint">No organisations exist yet — create one first.</span>}
          {organisations.map((o) => (
            <div key={o.id} className={s.orgChoice}>
              <label className={s.orgName}>
                <input type="checkbox" checked={o.id in chosen} onChange={(e) => toggle(o.id, e.target.checked)} />
                <span>{o.name}</span>
                {o.is_platform && <Chip tone="accent" title="Members of the platform organisation administer this installation">platform</Chip>}
              </label>
              {o.id in chosen && (
                <Toggle
                  checked={chosen[o.id]}
                  onChange={(v) => setChosen((prev) => ({ ...prev, [o.id]: v }))}
                  label="may administer it"
                />
              )}
            </div>
          ))}
        </div>
      </Field>
      {count === 0 && (
        <Notice tone="info">
          Without an organisation they can sign in and will be told they are not linked yet. You can add
          organisations afterwards from the list below.
        </Notice>
      )}
    </Modal>
  );
}
