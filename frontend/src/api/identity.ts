/**
 * Which organisation the person is acting for.
 *
 * Who you ARE is the account you signed in with (`../auth/store`) and is not
 * yours to choose here. On whose behalf you act IS: a person with several
 * memberships holds exactly one organisation's authority at a time, and the
 * choice decides both what they may do and who owns what they create.
 *
 * It is remembered in localStorage so a reload keeps it, and forgotten on
 * sign-out — the next person at this browser must not inherit it. The backend
 * refuses an organisation the person is not a member of, so this is a selector
 * and never a credential.
 */

import { useSyncExternalStore } from "react";

const ORG_STORAGE_KEY = "mdpp.actingOrg";
const listeners = new Set<() => void>();
let currentOrg: string | null = read(ORG_STORAGE_KEY);

function read(key: string): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
    // left behind by the development identity picker, which no longer exists
    localStorage.removeItem("mdpp.actingAs");
    localStorage.removeItem("mdpp.devSession");
  } catch {
    /* private mode etc. — in-memory only */
  }
}

export const identityStore = {
  /** The membership being acted under, or null to let it be implied (only
   *  unambiguous when the person has exactly one). */
  getOrganisation: (): string | null => currentOrg,
  setOrganisation(organisationId: string | null) {
    currentOrg = organisationId && organisationId.trim() ? organisationId.trim() : null;
    write(ORG_STORAGE_KEY, currentOrg);
    listeners.forEach((l) => l());
  },

  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/** The organisation currently acted under, and a setter. */
export function useActingOrganisation(): [string | null, (id: string | null) => void] {
  const org = useSyncExternalStore(
    identityStore.subscribe,
    identityStore.getOrganisation,
    () => null,
  );
  return [org, identityStore.setOrganisation];
}
