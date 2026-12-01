import { ReactNode, useState } from "react";
import { Button } from "../design/Button";
import { Card } from "../design/Card";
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
      <Card className={s.card}>
        <div className={s.brand}>
          <div className={s.mark}>{mark ?? "DP"}</div>
          <h1>{stage === "request" ? "Waiting for approval" : stage === "organisation" ? "Almost there" : "Account deactivated"}</h1>
          <div className={s.tagline}>{productName}</div>
        </div>
        <p className={s.lead}>
          {stage === "request"
            ? "Your request to join has been received. An administrator has to accept it before you can use the application."
            : stage === "organisation"
              ? "Your request was accepted, but you are not linked to an organisation yet. An administrator still has to say who you work for."
              : "An administrator has deactivated your account, so you cannot use the application. Nothing of yours was removed."}
        </p>
        <p className={s.hint}>
          {stage === "deactivated"
            ? "If you think this is a mistake, contact an administrator of this installation."
            : "There is nothing more for you to do. You can close this page and sign in again later."}
        </p>
        {email && (
          <div className={s.who}>
            signed in as <strong>{email}</strong>
          </div>
        )}
        {checked && !checking && <p className={s.hint}>Checked just now — nothing has changed yet.</p>}
        <div className={s.row}>
          <Button onClick={() => void check()} disabled={checking}>
            {checking ? "Checking…" : "Check again"}
          </Button>
          <Button variant="ghost" onClick={onSignOut}>
            Sign out
          </Button>
        </div>
      </Card>
    </div>
  );
}
