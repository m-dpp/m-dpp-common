import { useEffect, useRef, useState } from "react";
import { usePrincipal } from "../../api/principal";
import { Button } from "../../design/Button";
import { Card, CardBody, CardHeader } from "../../design/Card";
import { Notice } from "../../design/Notice";
import { errorMessage, useAsync } from "../../hooks/useAsync";
import { useOrganisationsWithRole } from "../../hooks/useOrganisationsWithRole";
import { testsText } from "../../i18n/bundles/tests";
import { useT } from "../../i18n/translate";
import { useMdpp } from "../../mdpp/context";
import type { TestListItem } from "../../mdpp/types";
import { NO_FILTERS, TestFilters, TestFiltersBar } from "./TestFilters";
import { RegisterTestModal, WithdrawTestModal } from "./TestModals";
import { TestsTable } from "./TestsTable";
import s from "./mdpp.module.css";
import { ROLE } from "../../api/roles";

// The screen is in parts: `TestFilters.tsx` (the filter bar), `TestsTable.tsx` (the table, a row,
// and the result it expands into), `TestModals.tsx` (register, withdraw). This file holds the list.

export { RegisterTest } from "./TestModals";
export type { RegisterTestProps } from "./TestModals";
export { SignatureChip } from "./TestsTable";

export interface TestsProps {
  /**
   * Pin the screen to ONE GS1 path — a host with a product in hand passes it;
   * mdpp-app's own admin leaves it out and gets the searchable list.
   */
  pathScope?: string | null;
  resourceType?: string;
  /** Hide the section chrome when the host supplies its own heading. */
  bare?: boolean;
  /** A note rendered beside each comparison (e.g. "inherited from the variant"). */
  comparisonNote?: React.ReactNode;
  /** The identifier whose declaration is EFFECTIVE for `pathScope` — an ancestor
   *  supplied by a host that knows the hierarchy. Without it a scoped test whose
   *  own identifier declares nothing expands to "nothing was declared", even
   *  when the host is showing an inherited claim right above it. Only applied to
   *  rows on `pathScope` itself: an unscoped listing spans identifiers that
   *  share no ancestor. */
  declarationPath?: string | null;
  /**
   * Called after a test CHANGED STATE here — registered, refreshed to a result,
   * withdrawn. A host that derives anything from the evidence (dpp-app's Molecular
   * tab resolves which claim each level inherits from how many VERIFIED tests it
   * holds) must recompute, or its expanded rows keep asking against yesterday's
   * basis: a batch whose first result just arrived would read "not declared" until
   * the browser was reloaded, while the model's claim sat one level up.
   */
  onChanged?: () => void | Promise<void>;
}

/** The list of tests and what narrows it: the filters, the organisations they offer, and
 *  the request that follows them. Pinned to `pathScope`, only "show withdrawn" applies. */
function useTestList(pathScope: string | null) {
  const mdpp = useMdpp();
  const { principal } = usePrincipal();
  const [filters, setFilters] = useState<TestFilters>(NO_FILTERS);
  const patch = (p: Partial<TestFilters>) => setFilters((f) => ({ ...f, ...p }));
  const { prefix, level, status, lab, requestedBy, analysisType, sort, includeWithdrawn } = filters;
  const effectivePrefix = pathScope ?? prefix;
  const list = useAsync(
    () =>
      mdpp.listTests({
        pathPrefix: effectivePrefix || undefined,
        level: pathScope ? "" : level,
        status: status || undefined,
        laboratoryId: lab || undefined,
        requestedBy: pathScope ? undefined : requestedBy || undefined,
        analysisType: analysisType || undefined,
        includeWithdrawn,
        sort,
      }),
    [mdpp, effectivePrefix, level, status, lab, requestedBy, analysisType, includeWithdrawn, sort, pathScope],
  );
  // `laboratory_id` and `requested_by` are m-dpp-identity organisation ids,
  // which mdpp stores directly — one id per organisation, everywhere.
  const { organisations: labs } = useOrganisationsWithRole(ROLE.LABORATORY);
  // who COMMISSIONED the test, as distinct from who ran it
  const { organisations: requesters } = useOrganisationsWithRole(ROLE.ECONOMIC_OPERATOR);

  // Open on the organisation you are acting for — same reasoning as the
  // Declarations screen, and applied on change rather than on every render so
  // clearing it sticks.
  const actingOrgId = principal?.organisation?.id ?? null;
  const commissions = (principal?.roles ?? []).includes(ROLE.ECONOMIC_OPERATOR);
  const appliedFor = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (appliedFor.current === actingOrgId) return;
    appliedFor.current = actingOrgId;
    setFilters((f) => ({ ...f, requestedBy: commissions && actingOrgId ? actingOrgId : "" }));
  }, [actingOrgId, commissions]);

  return { filters, patch, list, labs, requesters };
}

/** The one filter a screen pinned to an identifier has. */
function WithdrawnToggle({ shown, onChange }: { shown: boolean; onChange: (shown: boolean) => void }) {
  const tx = useT(testsText);
  return (
    <div className={s.toolbar}>
      <span className={s.spacer} />
      <Button size="sm" variant="ghost" onClick={() => onChange(!shown)}>
        {shown ? tx("hideWithdrawn") : tx("showWithdrawn")}
      </Button>
    </div>
  );
}

/**
 * Tests and their results, merged into one screen.
 *
 * A test and its result are the same thing at two moments in time, so splitting
 * them across two screens only makes someone navigate between them. A completed
 * row expands **in place** into the shared Comparison renderer; a pending or
 * errored row offers Refresh instead.
 */
export function Tests({ pathScope = null, resourceType = "tests", bare = false, comparisonNote, declarationPath = null, onChanged }: TestsProps) {
  // `tx`, not `t`: in this file `t` is a test
  const tx = useT(testsText);
  const mdpp = useMdpp();
  const { can } = usePrincipal();

  const { filters, patch, list, labs, requesters } = useTestList(pathScope);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState<TestListItem | null>(null);

  const items = list.data?.items ?? [];
  const mayWrite = can(resourceType, "create");
  const mayWithdraw = can(resourceType, "delete");

  const refresh = async (t: TestListItem) => {
    setBusy(t.id);
    setActionError(null);
    try {
      await mdpp.refreshTest(t.gs1_path, t.id);
      await list.reload();
      await onChanged?.();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const body = (
    <>
      {!pathScope && <TestFiltersBar filters={filters} onChange={patch} labs={labs} requesters={requesters} />}

      {pathScope && <WithdrawnToggle shown={filters.includeWithdrawn} onChange={(includeWithdrawn) => patch({ includeWithdrawn })} />}

      {list.error && <Notice tone="error">{list.error}</Notice>}
      {actionError && <Notice tone="error">{actionError}</Notice>}

      <TestsTable
        items={items}
        loading={list.loading}
        pathScope={pathScope}
        onIdentifier={Boolean(pathScope ?? filters.prefix)}
        expandedId={expanded}
        busyId={busy}
        mayWrite={mayWrite}
        mayWithdraw={mayWithdraw}
        comparisonNote={comparisonNote}
        declarationPath={declarationPath}
        onToggle={(t) => setExpanded(expanded === t.id ? null : t.id)}
        onRefresh={(t) => void refresh(t)}
        onWithdraw={setWithdrawing}
      />
    </>
  );

  return (
    <>
      {bare ? (
        body
      ) : (
        <Card>
          <CardHeader
            title={tx("title")}
            subtitle={
              pathScope
                ? tx("onPath", { path: pathScope })
                : list.data
                  ? tx("shownOfTotal", { shown: items.length, total: list.data.total })
                  : undefined
            }
            actions={mayWrite && (
              <Button size="sm" onClick={() => setRegistering(true)}>
                {pathScope ? tx("registerTestHere") : tx("registerATest")}
              </Button>
            )}
          />
          <CardBody>{body}</CardBody>
        </Card>
      )}

      {withdrawing && (
        <WithdrawTestModal
          test={withdrawing}
          onClose={() => setWithdrawing(null)}
          onDone={async () => { setWithdrawing(null); await list.reload(); await onChanged?.(); }}
        />
      )}

      {registering && (
        <RegisterTestModal
          gs1Path={pathScope ?? ""}
          labs={labs}
          onClose={() => setRegistering(false)}
          onSaved={() => { setRegistering(false); void list.reload().then(() => onChanged?.()); }}
        />
      )}
    </>
  );
}
