import { ReactNode, useEffect } from "react";
import { useActingAs, useActingOrganisation } from "../api/identity";
import { usePrincipal } from "../api/principal";
import { useAuth } from "../auth/context";
import { AccessPending } from "./AccessPending";
import { ChooseOrganisation } from "./ChooseOrganisation";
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
 * 3. accepted, but linked to no organisation → almost there;
 * 4. acts for several organisations and has chosen none → who are you working for?;
 * 5. otherwise → the application.
 *
 * Written once, here, so the two admin applications (and the viewer after them)
 * cannot drift on what a person without access sees.
 *
 * A DEVELOPMENT session skips 2–4: there the person is whoever the acting-as
 * picker says, and the picker lives inside the application.
 */
export function AuthGate({ productName, tagline, mark, children }: AuthGateProps) {
  const auth = useAuth();
  const { principal, loading, refresh } = usePrincipal();
  const [actingAs] = useActingAs();
  const [actingOrg, setActingOrg] = useActingOrganisation();

  // An organisation remembered in this browser that the person signed in now is
  // not a member of — someone else used this browser, or the membership was
  // removed. Identity refuses it (rightly: the selector grants nothing), which
  // would leave them inside with no authority and no hint why. Forget it, and
  // the normal rules apply: one membership is implied, several are asked about.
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

  if (!auth.signedIn && !auth.devSession) {
    return (
      <Login
        productName={productName}
        tagline={tagline}
        mark={mark}
        error={auth.error}
        onSignIn={auth.oidc ? () => void auth.signIn() : undefined}
        onRegister={auth.oidc ? () => void auth.register() : undefined}
        onDevEnter={auth.devIdentity ? auth.enterDev : undefined}
      />
    );
  }

  // Acting as a development identity (allowed only where the installation says
  // so): the picker inside the application decides who you are.
  // (Not signed in here means a development session: the way-in page above
  // lets nobody else through.)
  const development = auth.devIdentity && (actingAs !== null || !auth.signedIn);
  if (development) return <>{children}</>;

  // From here on: a real session. Wait for the first answer about who it is —
  // opening the application on a guess would flash the wrong page.
  if (!principal || (loading && !principal.authenticated) || stale) return <Splash />;

  const email = principal.account?.email ?? principal.subject?.email ?? null;
  if (principal.authenticated && !principal.subject) {
    return <AccessPending productName={productName} mark={mark} email={email} stage="request" onCheck={refresh} onSignOut={() => void auth.signOut()} />;
  }
  if (principal.authenticated && principal.organisations.length === 0) {
    return <AccessPending productName={productName} mark={mark} email={email} stage="organisation" onCheck={refresh} onSignOut={() => void auth.signOut()} />;
  }
  if (principal.authenticated && !principal.organisation && principal.organisations.length > 1) {
    return (
      <ChooseOrganisation
        productName={productName}
        mark={mark}
        name={principal.subject?.display_name ?? principal.account?.name ?? null}
        organisations={principal.organisations}
        onChoose={setActingOrg}
        onSignOut={() => void auth.signOut()}
      />
    );
  }
  return <>{children}</>;
}

function Splash() {
  return <div className={s.page} aria-busy="true" />;
}
