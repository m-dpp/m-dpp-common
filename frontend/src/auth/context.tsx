import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { identityStore } from "../api/identity";
import { useIdentity } from "../identity/context";
import { access } from "../i18n/bundles/access";
import { translate } from "../i18n/translate";
import { type OidcConfig, completeSignIn, isCallback, signOutUrl, startSignIn } from "./oidc";
import { authStore, useAccessToken } from "./store";

/**
 * How a person gets into this application: by signing in at the identity
 * provider. There is no other way in.
 *
 * The front-end carries no provider address of its own. It asks m-dpp-identity
 * where people sign in (`GET /about` → `auth`), so pointing an installation at
 * another provider is a change in one service and no rebuild of any front-end.
 */
export interface AuthState {
  /** `loading` until identity has said how people sign in here (and while the
   *  browser is leaving for the provider's logout). */
  status: "loading" | "ready";
  /** Sign-in is configured on this installation. */
  oidc: boolean;
  /** A session with the identity provider exists in this tab. */
  signedIn: boolean;
  /** Why signing in did not work, or why identity could not be asked. */
  error: string | null;
  signIn: () => Promise<void>;
  /** The provider's registration page — "Request access". */
  register: () => Promise<void>;
  /** Leave: ends the provider's session too. */
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export interface AuthProviderProps {
  /** This application's client id at the identity provider (e.g. `dpp-app`). */
  clientId: string;
  /**
   * Called after a sign-in with the in-app path the person was on. A host with
   * a router navigates there; this library is router-agnostic and has already
   * put the address bar right.
   */
  onReturn?: (path: string) => void;
  children: ReactNode;
}

export function AuthProvider({ clientId, onReturn, children }: AuthProviderProps) {
  const identity = useIdentity();
  const token = useAccessToken();
  const [status, setStatus] = useState<AuthState["status"]>("loading");
  const [config, setConfig] = useState<OidcConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  // An effect runs twice under React's strict mode; a sign-in code is good once.
  const started = useRef(false);
  const onReturnRef = useRef(onReturn);
  onReturnRef.current = onReturn;

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      let cfg: OidcConfig | null = null;
      try {
        const about = await identity.about();
        cfg = about.auth?.oidc ? { issuer: about.auth.oidc.issuer, clientId } : null;
        setConfig(cfg);
        authStore.configure(cfg);
      } catch (e) {
        setError(translate(access, "identityUnreachable", { why: e instanceof Error ? e.message : String(e) }));
        setStatus("ready");
        return;
      }
      try {
        if (cfg && isCallback()) {
          const { tokens, returnTo } = await completeSignIn(cfg);
          authStore.set(tokens);
          onReturnRef.current?.(returnTo);
        } else if (authStore.getTokens() && !authStore.getAccessToken()) {
          // a session from before a reload whose access token has run out
          await authStore.renew();
        }
      } catch (e) {
        setError(translate(access, "signInFailed", { why: e instanceof Error ? e.message : String(e) }));
      }
      setStatus("ready");
    })();
  }, [identity, clientId]);

  const begin = useCallback(
    async (register: boolean) => {
      if (!config) return;
      setError(null);
      try {
        await startSignIn(config, { register });
      } catch (e) {
        setError(translate(access, "providerUnreachable", { why: e instanceof Error ? e.message : String(e) }));
      }
    },
    [config],
  );

  const signOut = useCallback(async () => {
    const tokens = authStore.getTokens();
    // Where the provider's own logout is, asked BEFORE anything is forgotten:
    // once the tokens are cleared the way-in page would render, and a click on
    // "Sign in" there would race the logout that is about to happen.
    const url = config && tokens ? await signOutUrl(config, tokens) : null;
    if (url) setStatus("loading"); // nothing to click while the browser leaves
    // on whose behalf you were acting belongs to the session that is ending:
    // the next person at this browser must not inherit it
    identityStore.setOrganisation(null);
    authStore.clear();
    if (url) window.location.assign(url);
  }, [config]);

  const value = useMemo<AuthState>(
    () => ({
      status,
      oidc: config !== null,
      signedIn: token !== null,
      error,
      signIn: () => begin(false),
      register: () => begin(true),
      signOut,
    }),
    [status, config, token, error, begin, signOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth: wrap the tree in <AuthProvider>");
  return v;
}

/** `useAuth`, or null in a host that mounted no provider. */
export function useAuthOptional(): AuthState | null {
  return useContext(Ctx);
}
