import { useMemo, useState } from "react";
import { usePrincipal } from "../api/principal";
import type { ResourceAction, ResourcePermission, Role } from "../api/types";
import { Card, CardBody, CardHeader } from "../design/Card";
import { EmptyState } from "../design/EmptyState";
import { Notice } from "../design/Notice";
import { Table } from "../design/Table";
import { errorMessage, useAsync } from "../hooks/useAsync";
import { common } from "../i18n/bundles/common";
import { rbac } from "../i18n/bundles/rbac";
import { useT } from "../i18n/translate";
import s from "./Rbac.module.css";
import { Perms, useRbacApi } from "./rbacSource";

const ACTIONS: ResourceAction[] = ["list", "read", "create", "update", "delete"];

export function ResourcesPanel({ roles, perms }: { roles: Role[]; perms: Perms }) {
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

