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
  /** Why the last attempt did not work. */
  error?: ReactNode;
}

/** The way in: sign in, or ask for access. */
export function Login({ productName, tagline, mark, onSignIn, onRegister, error }: LoginProps) {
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
          !error && (
            <Notice tone="warn">
              Signing in is not configured on this installation, so there is no way in. Ask whoever runs it.
            </Notice>
          )
        )}
      </Card>
    </div>
  );
}
