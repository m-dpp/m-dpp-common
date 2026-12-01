import { useActingOrganisation } from "../api/identity";
import { usePrincipal } from "../api/principal";
import type { Role } from "../api/types";
import { Chip } from "../design/Chip";
import { Select } from "../design/Field";
import s from "./ActingAsSwitcher.module.css";

export interface ActingAsSwitcherProps {
  /** Role list for labels (fetched by the host, or omitted → raw role names). */
  roles?: Role[] | null;
}

/**
 * Who you are, and on whose behalf you are acting.
 *
 * The first is a fact — the account you signed in with — and is only shown.
 * The second is a choice: a person may act for several organisations, holds
 * exactly ONE organisation's authority at a time, and switches here. The picker
 * appears only when there is a choice to make.
 *
 * Roles are never merged across memberships, so the chips always show the
 * authority of exactly one organisation.
 *
 * (The name is historical: this used to also pick WHO you were, from a list of
 * seeded subjects, with no proof asked. That half is gone; everyone signs in.)
 */
export function ActingAsSwitcher({ roles }: ActingAsSwitcherProps) {
  const [actingOrg, setActingOrg] = useActingOrganisation();
  const { principal, loading, error } = usePrincipal();

  const label = (n: string) => roles?.find((r) => r.name === n)?.label ?? n;
  const choices = principal?.organisations ?? [];
  const who =
    principal?.subject?.display_name || principal?.account?.name || principal?.subject?.email || principal?.account?.email || "Not signed in";

  return (
    <div className={s.box} data-testid="acting-as">
      <div className={s.who}>
        <div className={s.name}>{loading && !principal ? "…" : who}</div>
        {principal?.organisation ? (
          <div className={s.org}>
            acting for {principal.organisation.name}
            {principal.is_org_admin && <span className={s.orgAdmin}> · org admin</span>}
          </div>
        ) : (
          <div className={s.org}>no organisation</div>
        )}
      </div>

      {/* Only shown when there is a choice: one membership needs no picker. */}
      {choices.length > 1 && (
        <>
          <div className={s.label}>
            <span>On behalf of</span>
          </div>
          <Select
            size_="sm"
            value={principal?.organisation?.id ?? actingOrg ?? ""}
            onChange={(e) => setActingOrg(e.target.value || null)}
            aria-label="Act on behalf of organisation"
          >
            {!principal?.organisation && <option value="">— choose an organisation —</option>}
            {choices.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
                {o.is_org_admin ? "  (admin)" : ""}
              </option>
            ))}
          </Select>
        </>
      )}

      {principal?.reason && !principal.organisation && <div className={s.reason}>{principal.reason}</div>}
      {error && <div className={s.reason}>{error}</div>}
      <div className={s.roles}>
        {(principal?.organisation ? principal.roles : []).map((r) => (
          <Chip key={r} tone="accent" title={r}>
            {label(r)}
          </Chip>
        ))}
      </div>
    </div>
  );
}
