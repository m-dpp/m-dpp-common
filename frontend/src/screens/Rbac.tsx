import { ReactNode, useMemo, useState } from "react";
import { useApi } from "../api/context";
import { usePrincipal } from "../api/principal";
import { useIdentity } from "../identity/context";
import { Card, CardBody } from "../design/Card";
import { EmptyState } from "../design/EmptyState";
import { Notice } from "../design/Notice";
import { SegmentedControl } from "../design/SegmentedControl";
import { useAsync } from "../hooks/useAsync";
import { rbac } from "../i18n/bundles/rbac";
import { useT } from "../i18n/translate";
import s from "./Rbac.module.css";
import { RbacSourceCtx } from "./rbacSource";
import { AttributesPanel } from "./RbacAttributes";
import { ResourcesPanel } from "./RbacResources";
import { RolesPanel } from "./RbacRoles";

// The screen is in parts, one per tab: `RbacRoles.tsx`, `RbacAttributes.tsx`, `RbacResources.tsx`;
// `rbacSource.ts` says which service's matrices are being edited.

type Tab = "roles" | "attributes" | "resources";
type SourceKey = "app" | "identity";

export interface RbacProps {
  initialTab?: Tab;
  /** The resource type the host's policy uses for the access-control surface itself. */
  resourceType?: string;
  /** What to call the host app in the source switch, e.g. "dpp-app". Default: "This app", in the reader's language. */
  appLabel?: ReactNode;
}

/** Roles (dynamic data), attribute visibility per entity type, resource access. Every
 *  column here is rendered from the fetched roles — nothing is hardcoded. Reading the
 *  matrices needs `read` on `resourceType`; changing them needs `create`/`update`/`delete`. */
export function Rbac({ initialTab = "attributes", resourceType = "rbac", appLabel }: RbacProps) {
  const t = useT(rbac);
  const app = useApi();
  const identity = useIdentity();
  const { can } = usePrincipal();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [source, setSource] = useState<SourceKey>("app");
  // Roles come from identity whatever the selected source is.
  const roles = useAsync(() => identity.listRoles(), [identity]);
  const activeRoles = useMemo(() => (roles.data ?? []).filter((r) => r.active), [roles.data]);
  const sourceApi = source === "identity" ? identity : app;

  if (!can(resourceType, "read")) {
    return (
      <Card>
        <CardBody>
          <EmptyState title={t("notVisibleTitle")} description={t("notVisibleDescription", { resourceType })} />
        </CardBody>
      </Card>
    );
  }
  const perms = { create: can(resourceType, "create"), update: can(resourceType, "update"), delete: can(resourceType, "delete") };

  return (
    <RbacSourceCtx.Provider value={sourceApi}>
      <div className={s.toolbar}>
        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "attributes", label: t("tabAttributes") },
            { value: "resources", label: t("tabResources") },
            { value: "roles", label: t("tabRoles"), count: roles.data?.length },
          ]}
        />
        {tab !== "roles" && (
          <SegmentedControl<SourceKey>
            value={source}
            onChange={setSource}
            options={[
              { value: "app", label: appLabel ?? t("thisApp") },
              { value: "identity", label: t("identity") },
            ]}
          />
        )}
      </div>
      {roles.error && <Notice tone="error">{roles.error}</Notice>}
      {!perms.update && <Notice tone="info">{t("readOnly")}</Notice>}
      {tab !== "roles" && source === "identity" && (
        <Notice tone="info">{t.rich("editingIdentity")}</Notice>
      )}
      {tab === "roles" && <RolesPanel roles={roles.data ?? []} onChanged={roles.reload} perms={perms} />}
      {tab === "attributes" && <AttributesPanel key={source} roles={activeRoles} perms={perms} />}
      {tab === "resources" && <ResourcesPanel key={source} roles={activeRoles} perms={perms} />}
    </RbacSourceCtx.Provider>
  );
}
