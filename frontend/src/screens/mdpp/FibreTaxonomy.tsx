import { useMemo, useState } from "react";
import { usePrincipal } from "../../api/principal";
import { Button } from "../../design/Button";
import { Card, CardBody, CardHeader } from "../../design/Card";
import { Chip, Tag } from "../../design/Chip";
import { EmptyState } from "../../design/EmptyState";
import { Field } from "../../design/Field";
import { Notice } from "../../design/Notice";
import { Toggle } from "../../design/Toggle";
import { useAsync } from "../../hooks/useAsync";
import { common } from "../../i18n/bundles/common";
import { fibres } from "../../i18n/bundles/fibres";
import { useT } from "../../i18n/translate";
import { useMdpp } from "../../mdpp/context";
import type { FibreNode } from "../../mdpp/types";
import s from "./mdpp.module.css";
import { TreeNode, buildForest, resolveTolerance, toleranceOf } from "./fibreTree";
import { NodeEditor } from "./FibreNodeEditor";
import { NodeModal } from "./FibreNodeModal";

/**
 * The fibre taxonomy — the composition hierarchy every declaration and every
 * result is expressed in.
 *
 * Two things elsewhere in the system are *defined here*, which is why this is a
 * screen and not a config file:
 *
 * - **`legal_name`** marks a legally-binding fibre name under EU 1007/2011.
 *   The comparison's official-fibre verdict resolves to the nearest
 *   ancestor-or-self carrying this flag — which is how merino and rambouillet
 *   both come out as "wool".
 * - **`tolerance`** (an attribute, in absolute percentage points) is what every
 *   quantity verdict is measured against. It is inherited **nearest
 *   ancestor-or-self wins**, so setting it on a family covers everything
 *   beneath it until a child overrides it.
 *
 * Both are shown resolved on a node, so the effect of an edit is visible here
 * rather than only in a comparison somewhere else.
 */
export interface FibreTaxonomyProps {
  /** The RBAC resource type the taxonomy is gated on in the host's policy. */
  resourceType?: string;
}

export function FibreTaxonomy({ resourceType = "fibre_nodes" }: FibreTaxonomyProps) {
  const t = useT(fibres);
  const tc = useT(common);
  const mdpp = useMdpp();
  const { can } = usePrincipal();
  const [includeRemoved, setIncludeRemoved] = useState(false);
  const nodes = useAsync(() => mdpp.listFibreNodes({ includeRemoved }), [mdpp, includeRemoved]);
  // A failed load is one of two very different things: mdpp refused or could
  // not answer about the taxonomy, or mdpp is not there at all (a host's proxy
  // answers 500 for an upstream it cannot reach). Only the probe tells them
  // apart, and "HTTP 500" helps nobody with either.
  const reachable = useAsync(() => (nodes.error ? mdpp.ping() : Promise.resolve(true)), [mdpp, nodes.error]);
  const down = !!nodes.error && !reachable.loading && reachable.data === false;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const all = nodes.data ?? [];
  const byId = useMemo(() => new Map(all.map((n) => [n.id, n])), [all]);
  const forest = useMemo(() => buildForest(all), [all]);
  const selected = selectedId ? byId.get(selectedId) ?? null : null;

  const mayWrite = can(resourceType, "update");
  const mayCreate = can(resourceType, "create");

  return (
    <div className={s.taxonomyLayout}>
      <Card>
        <CardHeader
          title={t("title")}
          subtitle={t.n("nodes", all.length)}
          actions={mayCreate && <Button size="sm" onClick={() => setCreating(true)}>{t("addFibre")}</Button>}
        />
        <CardBody>
          <Field label="">
            <Toggle
              checked={includeRemoved}
              onChange={(v) => setIncludeRemoved(v)}
              label={t("showRemoved")}
            />
          </Field>
          {nodes.error && (
            <Notice tone="error">
              {down
                ? t.rich("serviceDown", { url: mdpp.baseUrl, error: nodes.error })
                : t("loadFailed", { error: nodes.error })}
            </Notice>
          )}
          {/* an error is not an empty taxonomy — saying "No fibres yet" under it would be a second, false message */}
          {nodes.error ? null : forest.length === 0 ? (
            <EmptyState
              compact
              title={nodes.loading ? tc("loading") : t("empty")}
              description={t("emptyDescription")}
            />
          ) : (
            <div className={s.tree} role="tree">
              {forest.map((t) => (
                <TreeRow
                  key={t.node.id}
                  tree={t}
                  depth={0}
                  byId={byId}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                />
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {selected ? (
        <NodeEditor
          key={selected.id}
          node={selected}
          all={all}
          byId={byId}
          canWrite={mayWrite}
          canDelete={can(resourceType, "delete")}
          onChanged={async () => { await nodes.reload(); }}
          onSelect={setSelectedId}
        />
      ) : (
        <Card>
          <CardBody>
            <EmptyState
              title={t("selectFibre")}
              description={t("selectFibreDescription")}
            />
          </CardBody>
        </Card>
      )}

      {creating && (
        <NodeModal
          all={all}
          parentId={selectedId}
          onClose={() => setCreating(false)}
          onSaved={async (created) => {
            setCreating(false);
            await nodes.reload();
            setSelectedId(created.id);
          }}
        />
      )}
    </div>
  );
}

// ── tree ─────────────────────────────────────────────────────────────────

function TreeRow({
  tree,
  depth,
  byId,
  selectedId,
  onSelect,
}: {
  tree: TreeNode;
  depth: number;
  byId: Map<string, FibreNode>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const t = useT(fibres);
  const [open, setOpen] = useState(depth < 2);
  const n = tree.node;
  const own = toleranceOf(n);
  const resolved = resolveTolerance(n, byId);
  const removed = Boolean(n.removed_at);

  return (
    <div>
      <div
        role="treeitem"
        aria-selected={n.id === selectedId}
        className={[
          s.treeNode,
          n.id === selectedId ? s.treeNodeSelected : "",
          removed ? s.treeNodeRemoved : "",
        ].filter(Boolean).join(" ")}
        onClick={() => onSelect(n.id)}
      >
        {tree.children.length > 0 ? (
          <button
            type="button"
            className={s.twisty}
            onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
            aria-label={open ? t("collapse") : t("expand")}
          >
            {open ? "▼" : "▶"}
          </button>
        ) : (
          <span className={s.twistySpacer} />
        )}
        <span className={s.nodeLabel}>{n.label}</span>
        {n.legal_name && <Tag title={t("legalTagTitle")}>{t("legalTag")}</Tag>}
        {resolved && (
          <Chip
            className={[s.tolBadge, own === null ? s.inheritedTol : ""].filter(Boolean).join(" ")}
            title={
              own === null
                ? t("toleranceInheritedTitle", { value: resolved.value, fibre: resolved.from.label })
                : t("toleranceOwnTitle", { value: resolved.value })
            }
          >
            ±{resolved.value}
          </Chip>
        )}
      </div>
      {open && tree.children.length > 0 && (
        <div className={s.treeChildren}>
          {tree.children.map((c) => (
            <TreeRow key={c.node.id} tree={c} depth={depth + 1} byId={byId} selectedId={selectedId} onSelect={onSelect} />
          ))}
        </div>
      )}
    </div>
  );
}

