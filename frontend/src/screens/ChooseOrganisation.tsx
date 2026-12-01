import { ReactNode } from "react";
import { Button } from "../design/Button";
import { Card } from "../design/Card";
import { Chip } from "../design/Chip";
import s from "./Login.module.css";

export interface ChooseOrganisationProps {
  productName: ReactNode;
  mark?: ReactNode;
  name?: string | null;
  organisations: { id: string; name: string; is_org_admin: boolean; is_platform: boolean }[];
  onChoose: (organisationId: string) => void;
  onSignOut: () => void;
}

/**
 * "Who are you working for?" — asked once after signing in, when the answer is
 * not obvious.
 *
 * A person may act for several organisations and holds exactly ONE
 * organisation's authority at a time; roles are never merged across them. Until
 * one is chosen they have no authority at all. That used to be discoverable only
 * in a small box at the foot of the sidebar, which is the wrong size for the
 * decision that determines what you may do and who owns what you create.
 *
 * The choice is remembered in this browser and changed from the sidebar.
 */
export function ChooseOrganisation({ productName, mark, name, organisations, onChoose, onSignOut }: ChooseOrganisationProps) {
  return (
    <div className={s.page}>
      <Card className={s.card}>
        <div className={s.brand}>
          <div className={s.mark}>{mark ?? "DP"}</div>
          <h1>Who are you working for?</h1>
          <div className={s.tagline}>{productName}</div>
        </div>
        <p className={s.lead}>
          {name ? `${name}, you` : "You"} can act for {organisations.length} organisations. Choose one — what you may
          do, and who owns what you create, follows from it.
        </p>
        <div className={s.choices}>
          {organisations.map((o) => (
            <button key={o.id} type="button" className={s.choice} onClick={() => onChoose(o.id)}>
              <span>{o.name}</span>
              <span>
                {o.is_platform && <Chip tone="accent">platform</Chip>} {o.is_org_admin && <Chip>admin</Chip>}
              </span>
            </button>
          ))}
        </div>
        <p className={s.hint}>You can switch at any time from the bottom of the sidebar.</p>
        <Button variant="ghost" onClick={onSignOut}>
          Sign out
        </Button>
      </Card>
    </div>
  );
}
