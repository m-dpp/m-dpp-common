import type { FibreNode } from "../../mdpp/types";

export interface TreeNode {
  node: FibreNode;
  children: TreeNode[];
}

export const TOLERANCE_KEY = "tolerance";

export function buildForest(nodes: FibreNode[]): TreeNode[] {
  const byId = new Map(nodes.map((n) => [n.id, { node: n, children: [] as TreeNode[] }]));
  const roots: TreeNode[] = [];
  for (const t of byId.values()) {
    const parent = t.node.parent_id ? byId.get(t.node.parent_id) : undefined;
    if (parent) parent.children.push(t);
    else roots.push(t);
  }
  const sort = (arr: TreeNode[]) => {
    arr.sort((a, b) => a.node.label.localeCompare(b.node.label));
    arr.forEach((t) => sort(t.children));
  };
  sort(roots);
  return roots;
}

/** Self first, then ancestors up to the root. */
function chainOf(node: FibreNode, byId: Map<string, FibreNode>): FibreNode[] {
  const out: FibreNode[] = [];
  const seen = new Set<string>();
  let cur: FibreNode | undefined = node;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    out.push(cur);
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
  }
  return out;
}

export function toleranceOf(n: FibreNode): number | null {
  const raw = (n.attrs ?? {})[TOLERANCE_KEY];
  const v = typeof raw === "string" ? Number.parseFloat(raw) : raw;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** The same nearest-wins walk the backend does, so the screen shows what a
 *  comparison would actually apply. */
export function resolveTolerance(node: FibreNode, byId: Map<string, FibreNode>): { value: number; from: FibreNode } | null {
  for (const n of chainOf(node, byId)) {
    const v = toleranceOf(n);
    if (v !== null) return { value: v, from: n };
  }
  return null;
}

export function resolveOfficial(node: FibreNode, byId: Map<string, FibreNode>): FibreNode | null {
  return chainOf(node, byId).find((n) => n.legal_name) ?? null;
}
