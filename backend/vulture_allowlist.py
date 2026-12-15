"""Names the dead-code check (vulture) cannot see being used.

Vulture reads the code without running it, so anything that is only reached
through a framework looks unused to it. List such names here, with the reason;
a name that is merely unused does not belong in this file, it should be removed.

Run the check from this directory with:  vulture
"""

# This is a library: what it offers is called from the services that install
# it, which vulture cannot see from here. Every name below was checked to be
# used by at least one of them (named after it). A name that no service uses
# does not belong here.

# m_dpp_common.db — dpp-app, m-dpp-app, m-dpp-identity (app/core/database.py)
build_engine
build_session_factory
make_get_db

# m_dpp_common.gs1
gs1_dl_base     # dpp-app, m-dpp-app
clean_gtin      # dpp-app, m-dpp-app
validate_gln    # m-dpp-identity

# m_dpp_common.identity.IdentityClient
_.get_organisation        # dpp-app, m-dpp-app
_.list_organisations      # m-dpp-app, both seed scripts
_.get_lab_config          # m-dpp-app
_.list_organisation_keys  # m-dpp-app
_.about                   # dpp-app, m-dpp-app

# m_dpp_common.orm — the mixin every service's models inherit; SQLAlchemy
# fills the two columns by name.
EntityMixin
apply_attrs_patch
_.created_at
_.updated_at

# m_dpp_common.rbac
_.for_entity    # all three services (app/core/rbac.py)

# m_dpp_common.scoping
produced_by     # m-dpp-app
readable        # dpp-app
