import { ReactNode } from "react";
import { Button } from "../design/Button";
import { Card } from "../design/Card";
import { Notice } from "../design/Notice";
import { access } from "../i18n/bundles/access";
import { LanguageSwitch } from "../i18n/LanguageSwitch";
import { useT } from "../i18n/translate";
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
  const t = useT(access);
  return (
    <div className={s.page}>
      <div className={s.lang}>
        <LanguageSwitch />
      </div>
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
              {t("signIn")}
            </Button>
            {onRegister && (
              <>
                <div className={s.or}>{t("noAccessYet")}</div>
                <Button size="lg" block onClick={onRegister}>
                  {t("requestAccess")}
                </Button>
                <p className={s.hint}>
                  {t("requestHint")}
                </p>
              </>
            )}
          </div>
        ) : (
          !error && (
            <Notice tone="warn">
              {t("notConfigured")}
            </Notice>
          )
        )}
      </Card>
    </div>
  );
}
