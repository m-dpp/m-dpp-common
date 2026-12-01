import { useEffect, useState } from "react";
import { useIdentity } from "../identity/context";
import { usePrincipal } from "../api/principal";
import type { JoinRequest, Subject } from "../api/types";
import { RoleChips } from "../components/RoleChips";
import { Button } from "../design/Button";
import { Card, CardBody, CardHeader } from "../design/Card";
import { Chip } from "../design/Chip";
import { EmptyState } from "../design/EmptyState";
import { Field, LabelledSelect } from "../design/Field";
import { Modal } from "../design/Modal";
import { Notice } from "../design/Notice";
import { DataTable } from "../design/Table";
import { Toggle } from "../design/Toggle";
import { errorMessage, useAsync } from "../hooks/useAsync";
import { common } from "../i18n/bundles/common";
import { people } from "../i18n/bundles/people";
import { useT } from "../i18n/translate";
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
  const t = useT(people);
  const tc = useT(common);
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

  const [linking, setLinking] = useState<Subject | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // What would lock you out is refused by the identity service; the controls
  // say so up front rather than letting the click fail. Your own subject can
  // never be deleted; the membership you are ACTING through cannot be unlinked.
  // A secondary membership of your own still can — it is not the access in use.
  const isSelf = (x: Subject) => principal?.sub != null && principal.sub === x.sub;
  const actingOrgId = principal?.organisation?.id ?? null;
  const SELF_DELETE = t("selfDelete");
  const SELF_UNLINK = t("selfUnlink");

  async function changed() {
    await Promise.all([subjects.reload(), requests.reload()]);
    await refreshPrincipal();
  }

  async function reject(r: JoinRequest) {
    if (!window.confirm(t("confirmReject", { email: r.email }))) return;
    await run(() => api.rejectJoinRequest(r.id));
  }

  async function remove(x: Subject) {
    if (!window.confirm(t(x.has_account ? "confirmRemoveWithAccount" : "confirmRemove", { who: x.display_name || x.sub }))) return;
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
            title={t("requestsTitle")}
            subtitle={t.n("requestsSubtitle", requests.data!.length)}
          />
          <CardBody flush>
            <DataTable
              rows={requests.data ?? []}
              rowKey={(r) => r.id}
              columns={[
                {
                  key: "who",
                  header: t("who"),
                  render: (r) => (
                    <div className={s.sub}>
                      <strong>{r.name || r.email}</strong>
                      <span className={s.subId}>{r.email}</span>
                    </div>
                  ),
                },
                {
                  key: "when",
                  header: t("asked"),
                  render: (r) => <span className="mdpp-muted">{r.requested_at ? new Date(r.requested_at).toLocaleString(t.locale) : "—"}</span>,
                },
                {
                  key: "actions",
                  header: "",
                  align: "right",
                  render: (r) => (
                    <div className={s.actions}>
                      {mayCreate && (
                        <Button size="sm" variant="primary" onClick={() => setAccepting(r)}>
                          {t("accept")}
                        </Button>
                      )}
                      {mayDelete && (
                        <Button size="sm" variant="danger" onClick={() => void reject(r)} title={t("rejectHint")}>
                          {t("reject")}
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
          title={t("title")}
          subtitle={subjects.data ? t.n("peopleCount", subjects.data.length) : undefined}
        />
        <CardBody flush>
          <DataTable
            rows={subjects.data ?? []}
            rowKey={(x) => x.id}
            empty={<EmptyState compact title={subjects.loading ? tc("loading") : t("empty")} description={t("emptyDescription")} />}
            columns={[
              {
                key: "subject",
                header: t("person"),
                render: (x) => (
                  <div className={s.sub}>
                    <span className="mdpp-row">
                      <strong>{x.display_name || x.sub}</strong>
                      {principal?.sub === x.sub && <Chip tone="accent">{t("you")}</Chip>}
                      {x.active === false && <Chip tone="warn" title={t("deactivatedHint")}>{t("deactivated")}</Chip>}
                      {x.active !== false && x.has_account === false && (
                        <Chip title={t("notSignedInYetHint")}>{t("notSignedInYet")}</Chip>
                      )}
                    </span>
                    <span className={s.subId}>{x.email || x.sub}</span>
                  </div>
                ),
              },
              {
                key: "org",
                header: t("memberOf"),
                render: (x) =>
                  x.memberships.length === 0 ? (
                    <span className="mdpp-faint">{t("noOrganisationYet")}</span>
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
                                  ? t("administersHint", { org: m.organisation?.name ?? t("thisOrganisation") })
                                  : t("letAdministerHint", { org: m.organisation?.name ?? t("thisOrganisation") })
                              }
                              onClick={() => run(() => api.setMembershipOrgAdmin(m.id, !m.is_org_admin))}
                            >
                              {m.is_org_admin ? t("orgAdmin") : t("makeAdmin")}
                            </button>
                          ) : (
                            m.is_org_admin && <Chip tone="accent" title={t("orgAdminHint")}>{t("orgAdmin")}</Chip>
                          )}
                          {mayDelete && (
                            <button
                              type="button"
                              className={s.unlink}
                              disabled={isSelf(x) && m.organisation?.id === actingOrgId}
                              title={isSelf(x) && m.organisation?.id === actingOrgId ? SELF_UNLINK : t("unlinkFrom", { org: m.organisation?.name ?? t("thisOrganisation") })}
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
                header: t("rolesPerOrganisation"),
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
                            emptyText={t("organisationHasNoRoles")}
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
                          {x.memberships.length ? t("addOrganisation") : t("link")}
                        </Button>
                      )}
                      {mayDelete && (
                        <Button
                          size="sm"
                          disabled={isSelf(x)}
                          onClick={() => run(() => api.setSubjectActive(x.id, x.active === false))}
                          title={
                            isSelf(x)
                              ? t("selfDeactivate")
                              : x.active === false
                                ? t("reactivateHint")
                                : t("deactivateHint")
                          }
                        >
                          {x.active === false ? t("reactivate") : t("deactivate")}
                        </Button>
                      )}
                      {mayDelete && (
                        <Button size="sm" variant="danger" disabled={isSelf(x)} onClick={() => void remove(x)} title={isSelf(x) ? SELF_DELETE : t("removeHint")}>
                          {tc("remove")}
                        </Button>
                      )}
                    </div>
                  ) : (
                    <span className="mdpp-faint mdpp-xs">{t("readOnly")}</span>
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
      <LinkModal
        subject={linking}
        organisations={orgs.data ?? []}
        onClose={() => setLinking(null)}
        onDone={async () => { setLinking(null); await changed(); }}
      />
    </>
  );
}

function LinkModal({ subject, organisations, onClose, onDone }: { subject: Subject | null; organisations: { id: string; name: string }[]; onClose: () => void; onDone: () => Promise<void> }) {
  const t = useT(people);
  const tc = useT(common);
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
      title={t("linkTitle", { who: subject?.display_name || subject?.sub || "" })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
          <Button variant="primary" disabled={busy || !orgId} onClick={submit}>{t("addOrganisation")}</Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <LabelledSelect
        label={t("organisation")}
        value={orgId}
        onChange={(e) => setOrgId(e.target.value)}
        placeholder={t("choose")}
        options={available.map((o) => ({ value: o.id, label: o.name }))}
        hint={t("organisationHint")}
      />
      <Field
        label={t("mayAdminister")}
        hint={t("mayAdministerHint")}
      >
        <Toggle checked={isOrgAdmin} onChange={setIsOrgAdmin} label={isOrgAdmin ? tc("yes") : tc("no")} />
      </Field>
      {(subject?.memberships.length ?? 0) > 0 && (
        <Notice tone="info">
          {t("alreadyActsFor", { orgs: subject!.memberships.map((m) => m.organisation?.name).filter(Boolean).join(", ") })}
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
  const t = useT(people);
  const tc = useT(common);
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
      title={t("acceptTitle", { who: request?.name || request?.email || "" })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
          <Button variant="primary" disabled={busy} onClick={submit}>
            {count === 0 ? t("acceptWithoutOrganisation") : t.n("acceptFor", count)}
          </Button>
        </>
      }
    >
      {err && <Notice tone="error">{err}</Notice>}
      <div className={s.subId}>{request?.email}</div>
      <Field
        label={t("whichOrganisations")}
        hint={t("whichOrganisationsHint")}
      >
        <div className={s.orgChoices}>
          {organisations.length === 0 && <span className="mdpp-faint">{t("noOrganisationsExist")}</span>}
          {organisations.map((o) => (
            <div key={o.id} className={s.orgChoice}>
              <label className={s.orgName}>
                <input type="checkbox" checked={o.id in chosen} onChange={(e) => toggle(o.id, e.target.checked)} />
                <span>{o.name}</span>
                {o.is_platform && <Chip tone="accent" title={t("platformHint")}>{t("platform")}</Chip>}
              </label>
              {o.id in chosen && (
                <Toggle
                  checked={chosen[o.id]}
                  onChange={(v) => setChosen((prev) => ({ ...prev, [o.id]: v }))}
                  label={t("mayAdministerIt")}
                />
              )}
            </div>
          ))}
        </div>
      </Field>
      {count === 0 && (
        <Notice tone="info">
          {t("acceptWithoutInfo")}
        </Notice>
      )}
    </Modal>
  );
}
