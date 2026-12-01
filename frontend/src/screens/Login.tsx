import { ReactNode } from "react";
import { Button } from "../design/Button";
import { Card } from "../design/Card";
import { Notice } from "../design/Notice";
import s from "./Login.module.css";

export interface LoginProps {
  productName: ReactNode;
  tagline?: ReactNode;
  mark?: ReactNode;
  /** Sign in at the identity provider. Omit when sign-in is not configured here. */
  onSignIn?: () => void;
  /** The provider's registration page. An account is not access: an
   *  administrator accepts the request afterwards. */
  onRegister?: () => void;
  /** Enter with a development identity. Passed only where the installation allows it. */
  onDevEnter?: () => void;
  /** Why the last attempt did not work. */
  error?: ReactNode;
}

/**
 * The way in. What it offers is decided by the installation, not by the app:
 * the host passes the handlers that exist, and this renders exactly those.
 */
export function Login({ productName, tagline, mark, onSignIn, onRegister, onDevEnter, error }: LoginProps) {
  return (
    <div className={s.page}>
      <Card className={s.card}>
        <div className={s.brand}>
          <div className={s.mark}>{mark ?? "DP"}</div>
          <h1>{productName}</h1>
          {tagline && <div className={s.tagline}>{tagline}</div>}
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        {onSignIn ? (
          <div className={s.actions}>
            <Button variant="primary" size="lg" block onClick={onSignIn}>
              Sign in
            </Button>
            {onRegister && (
              <>
                <div className={s.or}>no access yet?</div>
                <Button size="lg" block onClick={onRegister}>
                  Request access
                </Button>
                <p className={s.hint}>
                  You create an account and confirm your email address with a code. An administrator then
                  accepts your request — until that happens you can sign in, but not use the application.
                </p>
              </>
            )}
          </div>
        ) : (
          !onDevEnter && !error && (
            <Notice tone="warn">
              Signing in is not configured on this installation, so there is no way in. Ask whoever runs it.
            </Notice>
          )
        )}

        {onDevEnter && (
          <Notice tone="dev">
            <div className={s.dev}>
              <span>
                <strong>Development.</strong> This installation lets you enter without signing in and act as any
                seeded subject. A server does not offer this.
              </span>
              <Button size="sm" block onClick={onDevEnter}>
                Continue with a development identity
              </Button>
            </div>
          </Notice>
        )}
      </Card>
    </div>
  );
}
