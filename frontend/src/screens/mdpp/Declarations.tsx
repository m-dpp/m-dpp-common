import { PassportButton } from "../../passport";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePrincipal } from "../../api/principal";
import { Button } from "../../design/Button";
import { Card, CardBody, CardHeader } from "../../design/Card";
import { Chip, Tag } from "../../design/Chip";
import { EmptyState } from "../../design/EmptyState";
import { Field, LabelledInput, LabelledSelect } from "../../design/Field";
import { Modal } from "../../design/Modal";
import { Notice } from "../../design/Notice";
import { DataTable, type Column } from "../../design/Table";
import { errorMessage, useAsync } from "../../hooks/useAsync";
import { useOrganisationsWithRole } from "../../hooks/useOrganisationsWithRole";
import { common } from "../../i18n/bundles/common";
import { declarations } from "../../i18n/bundles/declarations";
import { useT } from "../../i18n/translate";
import { useMdpp } from "../../mdpp/context";
import type { DeclarationListItem, Gs1Level } from "../../mdpp/types";
import { CompositionEditor, type CompositionRow, toComponents } from "./CompositionEditor";
import s from "./mdpp.module.css";
import { ROLE } from "../../api/roles";

const LEVELS: Gs1Level[] = ["model", "variant", "batch", "item"];

export interface DeclarationsProps {
  /**
   * Pin the screen to ONE GS1 path. A host with a product in hand (dpp-app's
   * product detail) passes it; mdpp-app's own admin leaves it out and gets the
   * unscoped, searchable list. Scoping hides the search controls rather than
   * pre-filling them — the path is not the user's to change here.
   */
  pathScope?: string | null;
  /** The RBAC resource type declarations are gated on in the host's policy. */
  resourceType?: string;
}

export function Declarations({ pathScope = null, resourceType = "declarations" }: DeclarationsProps) {
  const t = useT(declarations);
  const tc = useT(common);
  const mdpp = useMdpp();
  const { can, principal } = usePrincipal();

  const [prefix, setPrefix] = useState("");
  const [level, setLevel] = useState<Gs1Level | "">("");
  const [declaredBy, setDeclaredBy] = useState("");
  type Versions = "current" | "all" | "withdrawn";
  const [versions, setVersions] = useState<Versions>("current");
  const currentOnly = versions === "current";
  const includeWithdrawn = versions === "withdrawn";

  // `declared_by` is an m-dpp-identity organisation id, which mdpp stores
  // directly — one id per organisation, the same in every service.
  const { organisations: declarers } = useOrganisationsWithRole(ROLE.ECONOMIC_OPERATOR);

  // Open on the organisation you are acting for, so what you can write and what
  // you see line up. Applied when that organisation CHANGES, never on every
  // render, or clearing the filter would be undone on the spot.
  const actingOrgId = principal?.organisation?.id ?? null;
  const declares = (principal?.roles ?? []).includes(ROLE.ECONOMIC_OPERATOR);
  const appliedFor = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (appliedFor.current === actingOrgId) return;
    appliedFor.current = actingOrgId;
    setDeclaredBy(declares && actingOrgId ? actingOrgId : "");
  }, [actingOrgId, declares]);
  const [selected, setSelected] = useState<string | null>(pathScope);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const effectivePrefix = pathScope ?? prefix;
  const list = useAsync(
    () =>
      mdpp.listDeclarations({
        pathPrefix: effectivePrefix || undefined,
        level: pathScope ? "" : level,
        declaredBy: pathScope ? undefined : declaredBy || undefined,
        currentOnly: pathScope ? false : currentOnly,
        includeWithdrawn: pathScope ? true : includeWithdrawn,
      }),
    [mdpp, effectivePrefix, level, declaredBy, currentOnly, includeWithdrawn, pathScope],
  );

  const items = list.data?.items ?? [];
  const mayCreate = can(resourceType, "create");
  const mayWithdraw = can(resourceType, "delete");

  async function withdraw(d: DeclarationListItem) {
    setBusy(d.id);
    setActionError(null);
    try {
      await mdpp.withdrawDeclarationVersion(d.gs1_path, d.version);
      await list.reload();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const columns: Column<DeclarationListItem>[] = useMemo(
    () => [
      ...(pathScope
        ? []
        : [
            {
              key: "path",
              header: t("gs1Path"),
              render: (d: DeclarationListItem) => (
                <div className={s.pathCell}>
                  <span className={s.path}>{d.gs1_path}</span>
                  <PassportButton gs1Path={d.gs1_path} variant="ghost" style={{ alignSelf: "flex-start" }} />
                </div>
              ),
            } as Column<DeclarationListItem>,
            {
              key: "level",
              header: t("level"),
              render: (d: DeclarationListItem) => (d.level ? <Tag>{t(`level_${d.level}`)}</Tag> : <span className={s.sub}>—</span>),
            } as Column<DeclarationListItem>,
          ]),
      {
        key: "composition",
        header: t("declaredComposition"),
        render: (d) => (
          <div className={s.slugs}>
            {d.components.length === 0 && <span className={s.sub}>{tc("none")}</span>}
            {d.components.map((c) => (
              <Chip key={c.slug}>
                {c.slug} {Number(c.percentage.toFixed(3))}%
              </Chip>
            ))}
          </div>
        ),
      },
      {
        key: "version",
        header: t("version"),
        render: (d) => (
          <span className="mdpp-row" style={{ gap: 6 }}>
            v{d.version}
            {d.is_current && <Chip tone="ok" dot>{t("current")}</Chip>}
            {d.withdrawn_at && <Chip tone="warn">{t("withdrawn")}</Chip>}
          </span>
        ),
      },
      {
        key: "actions",
        header: "",
        align: "right" as const,
        render: (d: DeclarationListItem) =>
          mayWithdraw && !d.withdrawn_at ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy === d.id}
              title={
                d.is_current
                  ? t("withdrawCurrentVersion")
                  : t("withdrawVersion")
              }
              onClick={() => void withdraw(d)}
            >
              {busy === d.id ? t("withdrawing") : t("withdraw")}
            </Button>
          ) : null,
      },
      {
        key: "by",
        header: t("declaredBy"),
        render: (d) => (
          <div className={s.pathCell}>
            <span>{d.declared_by_name ?? d.declared_by}</span>
            <span className={s.sub}>
              {t(`reason_${d.reason}`)}
              {d.declared_at ? ` · ${new Date(d.declared_at).toLocaleDateString(t.locale)}` : ""}
            </span>
          </div>
        ),
      },
    ],
    [pathScope, mayWithdraw, busy, t, tc],
  );

  return (
    <>
      <Card>
        <CardHeader
          title={t("title")}
          subtitle={
            pathScope
              ? t("versionHistoryFor", { path: pathScope })
              : list.data
                ? t("shownOfTotal", { shown: items.length, total: list.data.total })
                : undefined
          }
          actions={
            mayCreate && (
              <Button size="sm" onClick={() => setCreating(true)}>
                {pathScope ? t("newVersion") : t("declareComposition")}
              </Button>
            )
          }
        />
        <CardBody>
          {!pathScope && (
            <div className={s.toolbar}>
              <div className={s.grow}>
                <LabelledInput
                  label={t("gs1PathStartsWith")}
                  placeholder="01/08718036001015"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                />
              </div>
              <LabelledSelect label={t("level")} value={level} onChange={(e) => setLevel(e.target.value as Gs1Level | "")}>
                <option value="">{t("anyLevel")}</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>{t(`level_${l}`)}</option>
                ))}
              </LabelledSelect>
              <LabelledSelect label={t("declaredBy")} value={declaredBy} onChange={(e) => setDeclaredBy(e.target.value)}>
                <option value="">{t("anyOrganisation")}</option>
                {declarers.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </LabelledSelect>
              <LabelledSelect label={t("versions")} value={versions} onChange={(e) => setVersions(e.target.value as Versions)}>
                <option value="current">{t("versionsCurrent")}</option>
                <option value="all">{t("versionsAll")}</option>
                <option value="withdrawn">{t("versionsWithdrawn")}</option>
              </LabelledSelect>
              {(prefix || level || declaredBy || !currentOnly) && (
                <Button size="sm" variant="ghost" onClick={() => { setPrefix(""); setLevel(""); setDeclaredBy(""); setVersions("current"); }}>
                  {t("clearFilters")}
                </Button>
              )}
            </div>
          )}
        </CardBody>
      </Card>

      {list.error && <Notice tone="error">{list.error}</Notice>}
      {actionError && <Notice tone="error">{actionError}</Notice>}

      <Card>
        <CardBody>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(d) => d.id}
            rowClassName={(d) => (d.withdrawn_at ? s.withdrawnRow : undefined)}
            selectedKey={selected}
            onRowClick={pathScope ? undefined : (d) => setSelected(d.gs1_path)}
            empty={
              list.loading ? (
                <EmptyState title={tc("loading")} />
              ) : (
                <EmptyState
                  title={t("empty")}
                  description={
                    effectivePrefix
                      ? t("emptyOnIdentifier")
                      : t("emptyUnscoped")
                  }
                />
              )
            }
          />
        </CardBody>
      </Card>

      {creating && (
        <NewVersionModal
          gs1Path={pathScope ?? selected ?? ""}
          onClose={() => setCreating(false)}
          onSaved={() => { setCreating(false); void list.reload(); }}
        />
      )}
    </>
  );
}

// ── the action on its own ────────────────────────────────────────────────

export interface DeclareCompositionProps {
  /** The identifier the composition is declared for. */
  gs1Path: string;
  onDeclared?: () => void | Promise<void>;
  label?: string;
  /** The RBAC resource type declarations are gated on in the host's policy. */
  resourceType?: string;
}

/**
 * Just the "declare a composition" action — the button and its modal, without
 * the list. A host that already shows the declaration (dpp-app's Molecular tab
 * shows the *effective* one, resolved up the chain) mounts this rather than a
 * second table that would repeat it.
 */
export function DeclareComposition({
  gs1Path,
  onDeclared,
  label,
  resourceType = "declarations",
}: DeclareCompositionProps) {
  const t = useT(declarations);
  const { can } = usePrincipal();
  const [open, setOpen] = useState(false);
  if (!can(resourceType, "create")) return null;
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>{label ?? t("declareCompositionHere")}</Button>
      {open && (
        <NewVersionModal
          gs1Path={gs1Path}
          onClose={() => setOpen(false)}
          onSaved={async () => { setOpen(false); await onDeclared?.(); }}
        />
      )}
    </>
  );
}

// ── new version ──────────────────────────────────────────────────────────

// The values the API takes; their explanations are `reasonLong_<value>` in the bundle.
const REASONS = ["initial", "correction", "spec_change", "post_test"] as const;

function NewVersionModal({
  gs1Path,
  onClose,
  onSaved,
}: {
  /** Fixed when the screen is path-scoped; otherwise the starting value of an
   *  editable field, because there is no other way to make a FIRST declaration
   *  on a product that has none. */
  gs1Path: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useT(declarations);
  const tc = useT(common);
  const mdpp = useMdpp();
  const fibres = useAsync(() => mdpp.listFibreNodes(), [mdpp]);
  const [path, setPath] = useState(gs1Path);
  const pathFixed = Boolean(gs1Path);
  const [rows, setRows] = useState<CompositionRow[]>([{ fibre: "", percentage: "" }]);
  const [reason, setReason] = useState<(typeof REASONS)[number]>("initial");
  // Who declares is NOT a choice: it is the organisation you are acting for.
  // A picker of economic operators would offer options the service refuses,
  // because you may only declare as an organisation you represent.
  const { principal } = usePrincipal();
  const declaringOrg = principal?.organisation ?? null;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const components = toComponents(rows);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await mdpp.createDeclarationVersion(path.trim(), { reason, components });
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
      title={t("newVersionTitle")}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
          <Button onClick={save} disabled={saving || components.length === 0 || !declaringOrg || !path.trim()}>
            {saving ? t("saving") : t("createVersion")}
          </Button>
        </>
      }
    >
      <div className={s.detailGrid}>
        <Notice tone="info">
          {t.rich("neverEdited")}
        </Notice>

        <LabelledInput
          label={t("gs1Path")}
          value={path}
          readOnly={pathFixed}
          onChange={(e) => setPath(e.target.value)}
          placeholder="01/08718036001015/10/LOT-2026-BB-001"
          hint={pathFixed ? undefined : t("gs1PathHint")}
        />
        <Field label={t("declaredBy")}>
          {declaringOrg ? (
            <div className={s.declaringOrg}>
              <strong>{declaringOrg.name}</strong>
              <span>{t("declaringOrgNote")}</span>
            </div>
          ) : (
            <Notice tone="warn">
              {t("noDeclaringOrg")}
            </Notice>
          )}
        </Field>
        <LabelledSelect label={t("reason")} value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
          {REASONS.map((r) => (
            <option key={r} value={r}>{t(`reasonLong_${r}`)}</option>
          ))}
        </LabelledSelect>

        <CompositionEditor rows={rows} onChange={setRows} fibres={fibres.data} disabled={saving} />

        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Modal>
  );
}
