import { ReactNode, useEffect } from "react";
import { useActingOrganisation } from "../api/identity";
import { usePrincipal } from "../api/principal";
import { useAuth } from "../auth/context";
import { AccessPending } from "./AccessPending";
import { Login } from "./Login";
import s from "./Login.module.css";

export interface AuthGateProps {
  productName: ReactNode;
  tagline?: ReactNode;
  mark?: ReactNode;
  /** The application itself — rendered only for someone who may be inside. */
  children: ReactNode;
}

/**
 * Everything between "a browser opened this address" and "the application".
 *
 * In order, and each one a different page because each is a different fact:
 *
 * 1. not signed in → the way in;
 * 2. signed in, nobody has accepted the request yet → waiting for approval;
 * 3. accepted, but linked to no organisation → almost there
 *    (and: switched off by an administrator → deactivated);
 * 4. otherwise → the application. Nobody is asked on whose behalf they work:
 *    a platform administrator is just that, and a person with several
 *    organisations starts in the first and switches in the sidebar.
 *
 * Written once, here, so the two admin applications (and the viewer after them)
 * cannot drift on what a person without access sees.
 */
export function AuthGate({ productName, tagline, mark, children }: AuthGateProps) {
  const auth = useAuth();
  const { principal, loading, refresh } = usePrincipal();
  const [actingOrg, setActingOrg] = useActingOrganisation();

  // An organisation remembered in this browser that the person signed in now is
  // not a member of — someone else used this browser, or the membership was
  // removed. Identity refuses it (rightly: the selector grants nothing), which
  // would leave them inside with no authority and no hint why. Forget it, and
  // the normal rule applies: they start in their first organisation.
  const stale =
    !!principal?.authenticated &&
    !!principal.subject &&
    !principal.organisation &&
    actingOrg !== null &&
    !principal.organisations.some((o) => o.id === actingOrg);
  useEffect(() => {
    if (stale) setActingOrg(null);
  }, [stale, setActingOrg]);

  if (auth.status === "loading") return <Splash />;

  if (!auth.signedIn) {
    return (
      <Login
        productName={productName}
        tagline={tagline}
        mark={mark}
        error={auth.error}
        onSignIn={auth.oidc ? () => void auth.signIn() : undefined}
        onRegister={auth.oidc ? () => void auth.register() : undefined}
      />
    );
  }

  // Signed in. Wait for the first answer about who it is —
  // opening the application on a guess would flash the wrong page.
  if (!principal || (loading && !principal.authenticated) || stale) return <Splash />;

  const email = principal.account?.email ?? principal.subject?.email ?? null;
  if (principal.authenticated && principal.subject && principal.subject.active === false) {
    return <AccessPending productName={productName} mark={mark} email={email} stage="deactivated" onCheck={refresh} onSignOut={() => void auth.signOut()} />;
  }
  if (principal.authenticated && !principal.subject) {
    return <AccessPending productName={productName} mark={mark} email={email} stage="request" onCheck={refresh} onSignOut={() => void auth.signOut()} />;
  }
  if (principal.authenticated && principal.organisations.length === 0) {
    return <AccessPending productName={productName} mark={mark} email={email} stage="organisation" onCheck={refresh} onSignOut={() => void auth.signOut()} />;
  }
  return <>{children}</>;
}

function Splash() {
  return <div className={s.page} aria-busy="true" />;
}
