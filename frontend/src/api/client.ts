import { authStore } from "../auth/store";
import { errors } from "../i18n/bundles/errors";
import { translate } from "../i18n/translate";
import { identityStore } from "./identity";
import type {
  AttrPermission,
  Principal,
  RbacAttribute,
  ResourcePermission,
  SyncAttrsResult,
} from "./types";

/**
 * The **attribute and resource matrices** — per entity type, and therefore per
 * service. dpp's product attributes and mdpp's declaration attributes differ,
 * so each app governs its own; m-dpp-identity governs `organisations`,
 * `subjects` and `rbac` the same way, through the same endpoints.
 *
 * Both clients implement it, which is what lets one Rbac screen point at either.
 */
export interface RbacApi {
  listEntityTypes(): Promise<string[]>;
  listAttributes(entityType?: string, opts?: { includeRemoved?: boolean }): Promise<RbacAttribute[]>;
  createAttribute(body: { entity_type: string; attr_key: string; description?: string }): Promise<RbacAttribute>;
  /** RETIRE (soft delete): rows kept, engine ignores them, sync skips the key. */
  deleteAttribute(id: string): Promise<void>;
  restoreAttribute(id: string): Promise<RbacAttribute>;
  syncAttrs(): Promise<SyncAttrsResult>;
  listAttrPermissions(entityType?: string): Promise<AttrPermission[]>;
  updateAttrPermission(id: string, body: { can_read?: boolean; can_write?: boolean }): Promise<AttrPermission>;
  listResourcePermissions(resourceType?: string): Promise<ResourcePermission[]>;
  updateResourcePermission(id: string, body: Partial<Omit<ResourcePermission, "id" | "resource_type" | "role_name">>): Promise<ResourcePermission>;
}

/**
 * What the shared screens need from an **app's own** backend. The consuming app
 * supplies an implementation — normally `createFetchClient({ baseUrl })` —
 * through `ApiProvider`. No URLs, no app-specific entities.
 *
 * Organisations, subjects, memberships and roles are **not** here: they are
 * served by m-dpp-identity, through `IdentityApiClient`. An app backend no
 * longer holds those tables at all.
 *
 * `me()` stays, and is not a duplicate of identity's: the principal is resolved
 * by identity, but the `permissions` an app reports are its OWN resource types
 * (`products`, `declarations`…). Each service answers for what it governs, and
 * `PrincipalProvider` merges the two.
 */
export interface AdminApiClient extends RbacApi {
  me(): Promise<Principal>;
}

/** Build a query string from defined, non-empty values (exported for app-specific clients). */
export function queryString(query?: Record<string, string | number | boolean | undefined | null>): string {
  if (!query) return "";
  const parts = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

export interface RequestOptions {
  body?: unknown;
  /** Which membership the request acts under — see `identityStore`. */
  getActingOrganisation?: () => string | null;
  actingOrganisationHeader?: string;
  /** The access token to send. Default: the signed-in session (`authStore`). */
  getAccessToken?: () => string | null;
  fetchImpl?: typeof fetch;
}

/** Low-level JSON request with the shared error shape and the caller's credentials:
 *  the access token (who) and the acting organisation (on whose behalf).
 *  App-specific clients (e.g. dpp-app's products) build on this.
 *
 *  A 401 on a request that carried a token means the token ran out between two
 *  renewals (a laptop woke up, a tab was in the background). The session is
 *  renewed once and the request repeated, so the person is not thrown to the
 *  sign-in page for something a refresh fixes. If renewing fails the session is
 *  over, the store says so, and the application shows the sign-in page. */
export async function requestJson<T>(method: string, url: string, opts: RequestOptions = {}): Promise<T> {
  const usesSession = opts.getAccessToken === undefined;
  const sent = (opts.getAccessToken ?? authStore.getAccessToken)();
  try {
    return await send<T>(method, url, opts, sent);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401 || !usesSession || authStore.getTokens() === null) throw e;
    if (!(await authStore.renew())) throw e;
    return await send<T>(method, url, opts, authStore.getAccessToken());
  }
}

async function send<T>(method: string, url: string, opts: RequestOptions, accessToken: string | null): Promise<T> {
  const f = opts.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  // WHO: proved by the access token. Every service forwards it to m-dpp-identity,
  // which is the only place it is validated.
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  // ON WHOSE BEHALF: sent separately from the token on purpose — who you are is
  // proved, which organisation you act under is chosen. The backend refuses a choice the
  // subject holds no membership for, so this header grants nothing by itself.
  const actingOrg = (opts.getActingOrganisation ?? identityStore.getOrganisation)();
  if (actingOrg) headers[opts.actingOrganisationHeader ?? DEFAULT_ACTING_ORG_HEADER] = actingOrg;
  const res = await f(url, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const detail = data && typeof data === "object" && "detail" in (data as Record<string, unknown>) ? (data as Record<string, unknown>).detail : data;
    const message = typeof detail === "string" ? detail : Array.isArray(detail) ? detail.map((d) => (d as { msg?: string }).msg ?? JSON.stringify(d)).join("; ") : translate(errors, "httpStatus", { status: res.status });
    throw new ApiError(res.status, detail, message);
  }
  return data as T;
}

export class ApiError extends Error {
  status: number;
  detail: unknown;
  constructor(status: number, detail: unknown, message?: string) {
    super(message ?? (typeof detail === "string" ? detail : translate(errors, "httpStatus", { status })));
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

export interface FetchClientOptions {
  /** Relative by default so the app stays same-origin (dev proxy / reverse proxy). */
  baseUrl?: string;
  /** Which membership requests act under — see `identityStore`. */
  getActingOrganisation?: () => string | null;
  fetchImpl?: typeof fetch;
  /** Paths under the base (defaults match the shared backend routers). */
  paths?: Partial<typeof DEFAULT_PATHS>;
}

/** Header carrying the organisation being acted under. */
export const DEFAULT_ACTING_ORG_HEADER = "X-Acting-Org";

export const DEFAULT_PATHS = {
  rbac: "/admin/rbac",
  me: "/me",
};

export function createFetchClient(opts: FetchClientOptions = {}): AdminApiClient {
  const base = (opts.baseUrl ?? "/api").replace(/\/+$/, "");
  const paths = { ...DEFAULT_PATHS, ...(opts.paths ?? {}) };

  const req = <T,>(method: string, path: string, body?: unknown, query?: Record<string, string | boolean | undefined>) =>
    requestJson<T>(method, `${base}${path}${queryString(query)}`, {
      body,
      getActingOrganisation: opts.getActingOrganisation,
      fetchImpl: opts.fetchImpl,
    });

  const rbac = paths.rbac;
  return {
    me: () => req("GET", paths.me),

    listEntityTypes: () => req("GET", `${rbac}/entity-types`),
    listAttributes: (entity_type, o = {}) =>
      req("GET", `${rbac}/attributes`, undefined, { entity_type, include_removed: o.includeRemoved || undefined }),
    createAttribute: (b) => req("POST", `${rbac}/attributes`, b),
    deleteAttribute: (id) => req("DELETE", `${rbac}/attributes/${id}`),
    restoreAttribute: (id) => req("POST", `${rbac}/attributes/${id}/restore`),
    syncAttrs: () => req("POST", `${rbac}/sync-attrs`),
    listAttrPermissions: (entity_type) => req("GET", `${rbac}/permissions`, undefined, { entity_type }),
    updateAttrPermission: (id, b) => req("PATCH", `${rbac}/permissions/${id}`, b),
    listResourcePermissions: (resource_type) => req("GET", `${rbac}/resource-permissions`, undefined, { resource_type }),
    updateResourcePermission: (id, b) => req("PATCH", `${rbac}/resource-permissions/${id}`, b),
  };
}
