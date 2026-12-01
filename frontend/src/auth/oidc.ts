/**
 * Signing in with OpenID Connect — the authorization-code flow with PKCE, and
 * nothing else.
 *
 * Deliberately **not** a wrapper around one provider's SDK. Everything here is
 * the standard: discovery, a redirect to the provider, a code exchanged for
 * tokens, a refresh, a logout redirect. Keycloak is the provider today; the day
 * another is offered beside it (or instead of it) this file does not change,
 * and neither does anything that calls it.
 *
 * It is also small enough to read in one sitting, which is the other reason it
 * is written out rather than imported: this library is consumed as source by
 * three applications, and a dependency here is a dependency in every one of
 * their builds.
 *
 * **Why the tokens never go near a URL the app keeps.** The provider returns a
 * one-time `code` in the address bar; it is exchanged immediately and the
 * address is rewritten, so a token is never in history, a bookmark or a log.
 */

import { access } from "../i18n/bundles/access";
import { langStore } from "../i18n/store";
import { translate } from "../i18n/translate";

export interface OidcConfig {
  /** The provider's issuer URL — what its tokens carry as `iss`. */
  issuer: string;
  /** This application's public client id at the provider. */
  clientId: string;
  /** Where the provider sends the browser back to. Default: this origin's root. */
  redirectUri?: string;
  scope?: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string | null;
  idToken: string | null;
  /** Epoch milliseconds at which the access token stops being accepted. */
  expiresAt: number;
}

interface Discovery {
  authorization_endpoint: string;
  token_endpoint: string;
  end_session_endpoint?: string;
}

/** What is remembered across the redirect to the provider and back. */
interface Transaction {
  state: string;
  verifier: string;
  /** Where in the app the person was, to return them there. */
  returnTo: string;
}

const TX_KEY = "mdpp.oidc.tx";

const discoveries = new Map<string, Promise<Discovery>>();

export function discover(issuer: string): Promise<Discovery> {
  const base = issuer.replace(/\/+$/, "");
  let d = discoveries.get(base);
  if (!d) {
    d = fetch(`${base}/.well-known/openid-configuration`, { headers: { Accept: "application/json" } }).then((r) => {
      if (!r.ok) throw new Error(translate(access, "providerNoAnswer", { status: r.status }));
      return r.json() as Promise<Discovery>;
    });
    // a failed lookup must not be remembered: the provider may simply be starting
    d.catch(() => discoveries.delete(base));
    discoveries.set(base, d);
  }
  return d;
}

function redirectUri(cfg: OidcConfig): string {
  return cfg.redirectUri ?? `${window.location.origin}/`;
}

function base64Url(bytes: Uint8Array): string {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function random(bytes = 32): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return base64Url(a);
}

async function challengeOf(verifier: string): Promise<string> {
  // `crypto.subtle` exists only in a secure context: https, or localhost.
  if (!crypto.subtle) {
    throw new Error(translate(access, "needsSecureAddress"));
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

/**
 * Send the browser to the provider. Does not return: the page is replaced.
 *
 * `register` asks the provider for its registration page instead of its sign-in
 * page (`prompt=create`, the standard way to say so) — the "Request access"
 * button. A provider that does not know the value shows its sign-in page, which
 * links to registration anyway.
 */
export async function startSignIn(cfg: OidcConfig, opts: { register?: boolean; returnTo?: string } = {}): Promise<void> {
  const d = await discover(cfg.issuer);
  const tx: Transaction = {
    state: random(16),
    verifier: random(48),
    returnTo: opts.returnTo ?? window.location.pathname + window.location.search,
  };
  sessionStorage.setItem(TX_KEY, JSON.stringify(tx));
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: redirectUri(cfg),
    response_type: "code",
    scope: cfg.scope ?? "openid",
    state: tx.state,
    code_challenge: await challengeOf(tx.verifier),
    code_challenge_method: "S256",
  });
  if (opts.register) params.set("prompt", "create");
  // the provider's pages (and the mails it sends) in the language chosen here
  params.set("ui_locales", langStore.get());
  window.location.assign(`${d.authorization_endpoint}?${params}`);
}

function toTokens(body: Record<string, unknown>, previous?: Tokens | null): Tokens {
  const expiresIn = typeof body.expires_in === "number" ? body.expires_in : 60;
  return {
    accessToken: String(body.access_token),
    // a provider may rotate the refresh token, or leave it out and mean "keep yours"
    refreshToken: typeof body.refresh_token === "string" ? body.refresh_token : previous?.refreshToken ?? null,
    idToken: typeof body.id_token === "string" ? body.id_token : previous?.idToken ?? null,
    expiresAt: Date.now() + expiresIn * 1000,
  };
}

async function tokenRequest(cfg: OidcConfig, form: Record<string, string>, previous?: Tokens | null): Promise<Tokens> {
  const d = await discover(cfg.issuer);
  const res = await fetch(d.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ client_id: cfg.clientId, ...form }),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof body.access_token !== "string") {
    const why = typeof body.error_description === "string" ? body.error_description : typeof body.error === "string" ? body.error : `HTTP ${res.status}`;
    throw new Error(String(why));
  }
  return toTokens(body, previous);
}

/** Is the browser arriving back from the provider? */
export function isCallback(): boolean {
  const q = new URLSearchParams(window.location.search);
  return (q.has("code") || q.has("error")) && q.has("state") && sessionStorage.getItem(TX_KEY) !== null;
}

/**
 * Finish a sign-in: exchange the one-time code and put the address back.
 * Returns the tokens and where in the app to return to.
 */
export async function completeSignIn(cfg: OidcConfig): Promise<{ tokens: Tokens; returnTo: string }> {
  const q = new URLSearchParams(window.location.search);
  const raw = sessionStorage.getItem(TX_KEY);
  sessionStorage.removeItem(TX_KEY);
  const tx = raw ? (JSON.parse(raw) as Transaction) : null;
  const returnTo = tx?.returnTo && tx.returnTo.startsWith("/") ? tx.returnTo : "/";
  // whatever happens next, the code must not stay in the address bar
  window.history.replaceState(null, "", returnTo);

  if (!tx || q.get("state") !== tx.state) {
    throw new Error(translate(access, "signInMismatch"));
  }
  if (q.has("error")) {
    throw new Error(q.get("error_description") ?? q.get("error") ?? translate(access, "signInNotCompleted"));
  }
  const tokens = await tokenRequest(cfg, {
    grant_type: "authorization_code",
    code: q.get("code") ?? "",
    redirect_uri: redirectUri(cfg),
    code_verifier: tx.verifier,
  });
  return { tokens, returnTo };
}

/** A new access token from the refresh token. Throws when the session is over. */
export function refresh(cfg: OidcConfig, tokens: Tokens): Promise<Tokens> {
  if (!tokens.refreshToken) return Promise.reject(new Error(translate(access, "sessionNotRenewable")));
  return tokenRequest(cfg, { grant_type: "refresh_token", refresh_token: tokens.refreshToken }, tokens);
}

/**
 * End the session AT THE PROVIDER, not only here. Forgetting the tokens alone
 * would leave the person signed in there, and the next "Sign in" would let
 * anyone at that browser straight back in without a password.
 */
export async function signOutUrl(cfg: OidcConfig, tokens: Tokens | null): Promise<string | null> {
  const d = await discover(cfg.issuer).catch(() => null);
  if (!d?.end_session_endpoint) return null;
  const params = new URLSearchParams({ client_id: cfg.clientId, post_logout_redirect_uri: redirectUri(cfg) });
  if (tokens?.idToken) params.set("id_token_hint", tokens.idToken);
  return `${d.end_session_endpoint}?${params}`;
}
