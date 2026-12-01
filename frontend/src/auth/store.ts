/**
 * The signed-in session: the tokens, kept where every API client can read them.
 *
 * The counterpart of `identityStore` (`../api/identity`), and deliberately the
 * same shape. That one holds the DEVELOPMENT identity and the acting
 * organisation; this one holds the proof of who you are. `requestJson` reads
 * both, so every client — the app's own, identity's, mdpp's — sends the same
 * credentials without being told to.
 *
 * **Per tab, on purpose.** The tokens live in `sessionStorage`: a reload keeps
 * the session, closing the tab ends it, and a refresh token is never left in a
 * store that outlives the browser session. A second tab signs in again, which
 * with a live session at the provider is a redirect the person does not see.
 */

import { useSyncExternalStore } from "react";
import { type OidcConfig, type Tokens, refresh } from "./oidc";

const STORAGE_KEY = "mdpp.auth";
/** Renew this long before the access token expires, so a request never carries a dying one. */
const RENEW_BEFORE_MS = 45_000;

const listeners = new Set<() => void>();
let tokens: Tokens | null = read();
let config: OidcConfig | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let renewing: Promise<boolean> | null = null;

function read(): Tokens | null {
  try {
    const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(STORAGE_KEY) : null;
    return raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    return null;
  }
}

function write(t: Tokens | null) {
  try {
    if (t) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(t));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* private mode etc. — in memory only */
  }
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!tokens || !config || !tokens.refreshToken) return;
  const wait = Math.max(tokens.expiresAt - Date.now() - RENEW_BEFORE_MS, 1_000);
  timer = setTimeout(() => void authStore.renew(), wait);
}

function set(next: Tokens | null) {
  tokens = next;
  write(next);
  schedule();
  listeners.forEach((l) => l());
}

export const authStore = {
  /** Told once, by the AuthProvider, how to renew. */
  configure(cfg: OidcConfig | null) {
    config = cfg;
    schedule();
  },

  /** The access token to send, or null when there is none worth sending. */
  getAccessToken: (): string | null => (tokens && tokens.expiresAt > Date.now() ? tokens.accessToken : null),

  /** The whole session, including an expired one that may still be renewable. */
  getTokens: (): Tokens | null => tokens,

  set,

  clear() {
    set(null);
  },

  /**
   * Renew the access token now. Concurrent callers share one attempt — thirty
   * requests failing together must not become thirty refreshes, since a
   * provider that rotates refresh tokens would reject all but the first.
   * Returns whether there is a usable session afterwards.
   */
  renew(): Promise<boolean> {
    if (renewing) return renewing;
    if (!tokens || !config || !tokens.refreshToken) {
      if (tokens && tokens.expiresAt <= Date.now()) set(null);
      return Promise.resolve(authStore.getAccessToken() !== null);
    }
    const [cfg, current] = [config, tokens];
    renewing = refresh(cfg, current)
      .then((next) => {
        set(next);
        return true;
      })
      .catch(() => {
        // the session is over at the provider: signed out, expired, or revoked
        set(null);
        return false;
      })
      .finally(() => {
        renewing = null;
      });
    return renewing;
  },

  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/** The current access token (null when signed out); re-renders when it changes. */
export function useAccessToken(): string | null {
  return useSyncExternalStore(authStore.subscribe, authStore.getAccessToken, () => null);
}
