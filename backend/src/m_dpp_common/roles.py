"""The names of the roles this platform defines, in one place.

A role's name is what permission rows, principals and the services' own rules are
keyed on. They are constants, not settings: the rules of the services are written
against them ("only an economic operator owns a product"), so an installation
cannot rename one. An installation may still ADD roles at run time; those have no
constant here and no rule written against them — the access-control matrices are
all that governs them.

`m_dpp_common.rbac.seed.JRC_ROLES` gives each its label and description.
"""

#: Whoever has no account, or whose account belongs to no organisation.
PUBLIC = "public"
END_USER_PROFESSIONAL = "end_user_professional"
RECYCLER = "recycler"
SUPPLY_CHAIN_PROFESSIONAL = "supply_chain_professional"
#: A market-surveillance authority: reads across organisations, changes nothing.
AUTHORITY = "authority"
#: A brand or manufacturer: owns products, declares compositions, commissions tests.
ECONOMIC_OPERATOR = "economic_operator"
#: A laboratory: results are read from it.
LABORATORY = "laboratory"
#: Governs the installation. Held by the platform organisation only.
PLATFORM_ADMIN = "platform_admin"
