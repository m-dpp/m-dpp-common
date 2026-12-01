import { ReactNode, useState } from "react";
import { Button } from "../design/Button";
import { Card } from "../design/Card";
import { access } from "../i18n/bundles/access";
import { common } from "../i18n/bundles/common";
import { LanguageSwitch } from "../i18n/LanguageSwitch";
import { useT } from "../i18n/translate";
import s from "./Login.module.css";

export interface AccessPendingProps {
  productName: ReactNode;
  mark?: ReactNode;
  /** Who is signed in — shown so the person can see WHICH account is waiting. */
  email?: string | null;
  /**
   * `request`: the account exists and nobody has accepted it yet.
   * `organisation`: accepted, but not yet linked to an organisation to act for.
   * `deactivated`: an administrator has switched this person off.
   */
  stage: "request" | "organisation" | "deactivated";
  /** Ask again — an administrator may have acted in the meantime. */
  onCheck: () => Promise<void>;
  onSignOut: () => void;
}

/**
 * Signed in, and not in yet.
 *
 * An account is not access: someone who registered has proved an email address
 * and nothing else. This is the page they see until an administrator accepts
 * them — said plainly, because the alternative is an application that opens and
 * shows nothing, which reads as broken.
 */
export function AccessPending({ productName, mark, email, stage, onCheck, onSignOut }: AccessPendingProps) {
  const t = useT(access);
  const tc = useT(common);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState(false);
  const check = async () => {
    setChecking(true);
    try {
      await onCheck();
      setChecked(true);
    } finally {
      setChecking(false);
    }
  };
  return (
    <div className={s.page}>
      <div className={s.lang}>
        <LanguageSwitch />
      </div>
      <Card className={s.card}>
        <div className={s.brand}>
          <div className={s.mark}>{mark ?? "DP"}</div>
          <h1>{t(stage === "request" ? "waitingTitle" : stage === "organisation" ? "almostTitle" : "deactivatedTitle")}</h1>
          <div className={s.tagline}>{productName}</div>
        </div>
        <p className={s.lead}>
          {t(stage === "request" ? "waitingLead" : stage === "organisation" ? "almostLead" : "deactivatedLead")}
        </p>
        <p className={s.hint}>
          {t(stage === "deactivated" ? "deactivatedHint" : "nothingToDo")}
        </p>
        {email && (
          <div className={s.who}>
            {t.rich("signedInAs", { email })}
          </div>
        )}
        {checked && !checking && <p className={s.hint}>{t("checkedNoChange")}</p>}
        <div className={s.row}>
          <Button onClick={() => void check()} disabled={checking}>
            {checking ? t("checking") : t("checkAgain")}
          </Button>
          <Button variant="ghost" onClick={onSignOut}>
            {tc("signOut")}
          </Button>
        </div>
      </Card>
    </div>
  );
}
