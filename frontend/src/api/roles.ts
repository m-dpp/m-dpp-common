/**
 * The names of the roles this platform defines — the front-end's copy of
 * `m_dpp_common/roles.py` in the back end. Constants, not settings: the screens
 * ask "is this an economic operator?" the same way the services' rules do.
 * A role added at run time has no constant here and no screen asks about it.
 */
export const ROLE = {
  PUBLIC: "public",
  END_USER_PROFESSIONAL: "end_user_professional",
  RECYCLER: "recycler",
  SUPPLY_CHAIN_PROFESSIONAL: "supply_chain_professional",
  /** A market-surveillance authority: reads across organisations, changes nothing. */
  AUTHORITY: "authority",
  /** A brand or manufacturer: owns products, declares compositions, commissions tests. */
  ECONOMIC_OPERATOR: "economic_operator",
  /** A laboratory: results are read from it. */
  LABORATORY: "laboratory",
  /** Governs the installation. Held by the platform organisation only. */
  PLATFORM_ADMIN: "platform_admin",
} as const;
