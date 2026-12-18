import { Comparison } from "../../components/Comparison/Comparison";
import { Fragment } from "react";
import { Button } from "../../design/Button";
import { Chip, Tag } from "../../design/Chip";
import { EmptyState } from "../../design/EmptyState";
import { Notice } from "../../design/Notice";
import { Table } from "../../design/Table";
import { useAsync } from "../../hooks/useAsync";
import { common } from "../../i18n/bundles/common";
import { keysText } from "../../i18n/bundles/keys";
import { testsText } from "../../i18n/bundles/tests";
import { useT } from "../../i18n/translate";
import { useMdpp } from "../../mdpp/context";
import type { ComparisonResponse, SignatureStatus, TestListItem, TestStatus } from "../../mdpp/types";
import { PassportButton } from "../../passport";
import s from "./mdpp.module.css";

const STATUS_TONE: Record<TestStatus, "neutral" | "ok" | "warn" | "error"> = {
  requested: "neutral",
  in_progress: "neutral",
  completed: "ok",
  error: "error",
};


interface RowHandlers {
  expanded: boolean;
  /** this test is being refreshed right now */
  busy: boolean;
  mayWrite: boolean;
  mayWithdraw: boolean;
  onToggle: () => void;
  onRefresh: () => void;
  onWithdraw: () => void;
}

/** Where the test stands: its status, whether the result counts, its signature, and a
 *  withdrawal with its reason. */
function StatusCell({ test: t }: { test: TestListItem }) {
  const tx = useT(testsText);
  return (
    <td>
      <span className="mdpp-row" style={{ gap: 6 }}>
        <Chip tone={STATUS_TONE[t.status]} dot>{tx(`status_${t.status}`)}</Chip>
        {t.verification_status && t.verification_status !== "verified" && (
          <Chip tone="warn">{tx(`verification_${t.verification_status}`)}</Chip>
        )}
        <SignatureChip status={t.signature_status} />
      </span>
      {t.status_message && <div className={s.sub}>{t.status_message}</div>}
      {t.withdrawn_at && (
        <div className={s.sub}>
          <Chip tone="warn">{tx("withdrawn")}</Chip>{" "}
          {t.withdrawn_reason ? tx("withdrawnReason", { reason: t.withdrawn_reason }) : tx("noReasonGiven")}
        </div>
      )}
    </td>
  );
}

/** See the result of a completed test, or refresh one that has none yet; and withdraw. */
function RowActions({ test: t, expanded, busy, mayWrite, mayWithdraw, onToggle, onRefresh, onWithdraw }: RowHandlers & { test: TestListItem }) {
  const tx = useT(testsText);
  return (
    <>
      {t.status === "completed" ? (
        <Button size="sm" variant="ghost" onClick={onToggle}>
          {expanded ? tx("hideResults") : tx("seeResults")}
        </Button>
      ) : (
        mayWrite && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={onRefresh}>
            {busy ? tx("refreshing") : tx("refresh")}
          </Button>
        )
      )}
      {/* A test registered against the wrong ticket is polling a
          result that was never about this product. Withdrawing is
          how that is corrected — the row is kept, it just stops
          counting as evidence. */}
      {mayWithdraw && !t.withdrawn_at && (
        <Button
          size="sm"
          variant="ghost"
          title={tx("withdrawThisTest")}
          onClick={onWithdraw}
        >
          {tx("withdraw")}
        </Button>
      )}
    </>
  );
}

/** One test in the table. `scoped`: the screen is pinned to one identifier, so the columns
 *  that would repeat it (path, level, who asked) are left out and the ticket rides under
 *  the laboratory. */
function TestRow({
  test: t,
  scoped,
  expanded,
  busy,
  mayWrite,
  mayWithdraw,
  onToggle,
  onRefresh,
  onWithdraw,
}: RowHandlers & { test: TestListItem; scoped: boolean }) {
  // `tx`, not `t`: here `t` is the test
  const tx = useT(testsText);
  return (
    <tr className={t.withdrawn_at ? s.withdrawnRow : undefined}>
      {!scoped && (
        <td>
          <div className={s.pathCell}>
            <span className={s.path}>{t.gs1_path}</span>
            <PassportButton gs1Path={t.gs1_path} variant="ghost" style={{ alignSelf: "flex-start" }} />
          </div>
        </td>
      )}
      {!scoped && <td>{t.level ? <Tag>{tx(`level_${t.level}`)}</Tag> : <span className={s.sub}>—</span>}</td>}
      {!scoped && <td>{t.requested_by_name ?? <span className={s.sub}>—</span>}</td>}
      <td>
        {/* pinned to one product the panel is narrow, so the ticket
            rides under the lab rather than claiming a column */}
        <div className={s.pathCell}>
          <span>{t.laboratory_name ?? t.laboratory_id}</span>
          {scoped && <span className={s.path}>{t.ticket_number}</span>}
        </div>
      </td>
      <td>
        {t.analysis_type
          ? <Chip tone={t.analysis_type === "in_loco" ? "neutral" : "warn"}>
              {tx(`type_${t.analysis_type}`)}
            </Chip>
          : <span className={s.sub}>—</span>}
      </td>
      {!scoped && <td><span className={s.path}>{t.ticket_number}</span></td>}
      <td className={s.sub}>{t.requested_at ? new Date(t.requested_at).toLocaleDateString(tx.locale) : "—"}</td>
      <td className={s.sub}>{t.analysed_at ? new Date(t.analysed_at).toLocaleDateString(tx.locale) : "—"}</td>
      <StatusCell test={t} />
      <td className={s.actionCol}>
        <RowActions test={t} expanded={expanded} busy={busy} mayWrite={mayWrite} mayWithdraw={mayWithdraw} onToggle={onToggle} onRefresh={onRefresh} onWithdraw={onWithdraw} />
      </td>
    </tr>
  );
}

/** The tests as a table; a completed one opens, in place, into its comparison. */
export function TestsTable({
  items,
  loading,
  pathScope,
  onIdentifier,
  expandedId,
  busyId,
  mayWrite,
  mayWithdraw,
  comparisonNote,
  declarationPath,
  onToggle,
  onRefresh,
  onWithdraw,
}: {
  items: TestListItem[];
  loading: boolean;
  /** the one identifier the screen is pinned to, if any */
  pathScope: string | null;
  /** the list is narrowed to an identifier (pinned, or typed in the filter) */
  onIdentifier: boolean;
  expandedId: string | null;
  busyId: string | null;
  mayWrite: boolean;
  mayWithdraw: boolean;
  comparisonNote?: React.ReactNode;
  declarationPath: string | null;
  onToggle: (t: TestListItem) => void;
  onRefresh: (t: TestListItem) => void;
  onWithdraw: (t: TestListItem) => void;
}) {
  const tx = useT(testsText);
  const tc = useT(common);
  const scoped = Boolean(pathScope);
  const columns = scoped ? 6 : 10;
  return (
    <Table compact={scoped}>
      <thead>
        <tr>
          {!scoped && <th>{tx("gs1Path")}</th>}
          {!scoped && <th>{tx("level")}</th>}
          {!scoped && <th>{tx("requestedBy")}</th>}
          <th>{tx("laboratory")}</th>
          <th>{tx("type")}</th>
          {!scoped && <th>{tx("ticket")}</th>}
          <th>{tx("requested")}</th>
          <th>{tx("result")}</th>
          <th>{tx("status")}</th>
          <th className={s.actionCol} />
        </tr>
      </thead>
      <tbody>
        {items.length === 0 && (
          <tr>
            <td colSpan={columns}>
              {loading ? (
                <EmptyState title={tc("loading")} />
              ) : (
                <EmptyState title={tx("empty")} description={onIdentifier ? tx("emptyOnIdentifier") : tx("emptyUnscoped")} />
              )}
            </td>
          </tr>
        )}
        {items.map((t) => (
          <Fragment key={t.id}>
            <TestRow
              test={t}
              scoped={scoped}
              expanded={expandedId === t.id}
              busy={busyId === t.id}
              mayWrite={mayWrite}
              mayWithdraw={mayWithdraw}
              onToggle={() => onToggle(t)}
              onRefresh={() => onRefresh(t)}
              onWithdraw={() => onWithdraw(t)}
            />
            {expandedId === t.id && (
              <tr>
                <td colSpan={columns} className={s.expando}>
                  <ResultPanel
                    test={t}
                    note={comparisonNote}
                    // only for rows on the scoped identifier — an unscoped
                    // listing spans identifiers that share no ancestor
                    declarationPath={pathScope && t.gs1_path === pathScope ? declarationPath : null}
                  />
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </Table>
  );
}

// ── the expanded result ──────────────────────────────────────────────────

/**
 * The comparison for this test's identifier, rendered by the shared component.
 *
 * mdpp answers per identifier, so the call returns every comparison on that
 * path; this narrows to the one test that was expanded. No verdict is computed
 * here — or anywhere outside mdpp-app.
 */
function ResultPanel({
  test,
  note,
  declarationPath,
}: {
  test: TestListItem;
  note?: React.ReactNode;
  declarationPath?: string | null;
}) {
  const tx = useT(testsText);
  const tk = useT(keysText);
  const mdpp = useMdpp();
  const cmp = useAsync<ComparisonResponse>(
    () => mdpp.comparison(test.gs1_path, { declarationPath: declarationPath ?? undefined }),
    [mdpp, test.gs1_path, declarationPath],
  );

  if (cmp.loading) return <div className={s.expandoEmpty}>{tx("loadingComparison")}</div>;
  if (cmp.error) return <Notice tone="error">{cmp.error}</Notice>;

  const mine = cmp.data?.comparisons.find((c) => c.test.id === test.id);
  if (!mine) {
    return (
      <div className={s.expandoEmpty}>
        {test.signature_status === "invalid"
          ? tk("sigHint_invalid")
          : test.verification_status && test.verification_status !== "verified"
          ? tx.rich("notCompared", {
              path: test.gs1_path,
              verification: tx(`verification_${test.verification_status}`),
            })
          : tx("noDeclaration")}
      </div>
    );
  }
  return <Comparison comparison={mine} contextNote={note} />;
}

/** signed / not signed / signature invalid — shown wherever a result is. */
export function SignatureChip({ status }: { status?: SignatureStatus | null }) {
  const tk = useT(keysText);
  if (!status) return null;
  return (
    <Chip tone={status === "signed" ? "ok" : status === "invalid" ? "error" : "neutral"} title={tk(`sigHint_${status}`)}>
      {tk(`sig_${status}`)}
    </Chip>
  );
}
