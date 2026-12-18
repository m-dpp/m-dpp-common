import { createContext, useContext } from "react";
import type { RbacApi } from "../api/client";

/**
 * Which service's matrices are being edited.
 *
 * Attribute and resource permissions are **per entity type, and therefore per
 * service**: dpp governs `products`, mdpp governs `declarations` and `tests`,
 * and m-dpp-identity governs `organisations`, `subjects` and `rbac`. There is no
 * one table to show, so the screen asks which.
 *
 * **Roles are not part of that split.** They live in identity and nowhere else,
 * so the Roles tab always talks to identity whichever source is selected — the
 * same role list is what every service's columns are rendered from.
 */
export const RbacSourceCtx = createContext<RbacApi | null>(null);

export function useRbacApi(): RbacApi {
  const api = useContext(RbacSourceCtx);
  if (!api) throw new Error("useRbacApi: only valid inside <Rbac>");
  return api;
}

/** What the acting principal may do on the access-control surface. */
export type Perms = { create: boolean; update: boolean; delete: boolean };
