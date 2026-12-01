import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { identityStore } from "../api/identity";
import { useIdentity } from "../identity/context";
import { type OidcConfig, completeSignIn, isCallback, signOutUrl, startSignIn } from "./oidc";
import { authStore, useAccessToken } from "./store";

/**
 * How a person gets into this application — and, in development, how they get in
 * without proving anything.
 *
 * Two ways in, and which exist is the INSTALLATION's decision, read from
 * m-dpp-identity (`GET /about` → `auth`) rather than built into the bundle:
 *
 * - **Sign in** (`oidc`): a redirect to the identity provider and back. The
 *   normal way, and the only one on a server.
 * - **A development identity** (`devIdentity`): pick any seeded subject and be
 *   it, no proof asked. What makes a demo usable; off unless the identity
 *   service was started with `AUTH_DEV_IDENTITY=true`.
 *
 * The front-end carries no provider address of its own. It asks identity where
 * people sign in, so pointing an installation at another provider is a change in
 * one service and no rebuild of any front-end.
 */
export interface AuthState {
  /** `loading` until identity has said how people sign in here. */
  status: "loading" | "ready";
  /** Real sign-in is configured on this installation. */
  oidc: boolean;
  /** The development identity picker may be shown. */
  devIdentity: boolean;
  /** A session with the identity provider exists in this tab. */
  signedIn: boolean;
  /** Inside the application without signing in — development only. */
  devSession: boolean;
  /** Why signing in did not work, or why identity could not be asked. */
  error: string | null;
  signIn: () => Promise<void>;
  /** The provider's registration page — "Request access". */
  register: () => Promise<void>;
  /** Enter with a development identity (no-op unless `devIdentity`). */
  enterDev: () => void;
  /** Leave: ends the provider session too, when there is one. */
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

const DEV_SESSION_KEY = "mdpp.devSession";

function readDevSession(): boolean {
  try {
    return localStorage.getItem(DEV_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

function writeDevSession(on: boolean) {
  try {
    if (on) localStorage.setItem(DEV_SESSION_KEY, "1");
    else localStorage.removeItem(DEV_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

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
  const [devIdentity, setDevIdentity] = useState(false);
  const [devSession, setDevSession] = useState<boolean>(readDevSession);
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
        const dev = about.auth?.dev_identity ?? false;
        setConfig(cfg);
        setDevIdentity(dev);
        authStore.configure(cfg);
        if (!dev) {
          // A development identity left in this browser from another time means
          // nothing here, and sending it would only earn a refusal.
          if (identityStore.get()) identityStore.set(null);
          writeDevSession(false);
          setDevSession(false);
        }
      } catch (e) {
        setError(`Could not ask the identity service how to sign in: ${e instanceof Error ? e.message : String(e)}`);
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
        setError(`Signing in did not work: ${e instanceof Error ? e.message : String(e)}`);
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
        setError(`Could not reach the sign-in service: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
    [config],
  );

  const enterDev = useCallback(() => {
    if (!devIdentity) return;
    writeDevSession(true);
    setDevSession(true);
  }, [devIdentity]);

  const signOut = useCallback(async () => {
    const tokens = authStore.getTokens();
    // Where the provider's own logout is, asked BEFORE anything is forgotten:
    // once the tokens are cleared the way-in page would render, and a click on
    // "Sign in" there would race the logout that is about to happen.
    const url = config && tokens ? await signOutUrl(config, tokens) : null;
    if (url) setStatus("loading"); // nothing to click while the browser leaves
    writeDevSession(false);
    setDevSession(false);
    // who you were acting as, and for whom, belongs to the session that is ending
    identityStore.set(null);
    identityStore.setOrganisation(null);
    authStore.clear();
    if (url) window.location.assign(url);
  }, [config]);

  const value = useMemo<AuthState>(
    () => ({
      status,
      oidc: config !== null,
      devIdentity,
      signedIn: token !== null,
      devSession: devSession && devIdentity,
      error,
      signIn: () => begin(false),
      register: () => begin(true),
      enterDev,
      signOut,
    }),
    [status, config, devIdentity, token, devSession, error, begin, enterDev, signOut],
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
