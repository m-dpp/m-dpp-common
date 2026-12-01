"""The auth seam — the request headers that say *who* and *on whose behalf*.

Since m-dpp-identity, principal RESOLUTION lives in
:mod:`m_dpp_common.identity`, not here. What remains in this package are the
request-scoped sources it resolves *from*:

    access token (Authorization: Bearer)  →  who is this request?   PROVED
    dev identity (X-Dev-Sub)              →  the same, ASSERTED — development only
    acting organisation (X-Acting-Org)    →  on whose behalf?       CHOSEN

An app forwards all three to m-dpp-identity and never interprets the first two
itself: identity validates the token, and identity decides whether the
development header is honoured at all (`AUTH_DEV_IDENTITY`).

Keeping them separate is what makes the acting-as switcher a real control rather
than a development trick: switching context changes authority and ownership
without touching who you are, and changing who you are must not silently carry
an organisation over.

``dev_identity`` is a development affordance — it reads a header anyone can
set, which is exactly why a deployment switches it off. The acting selector is
not temporary: the choice is the user's to make, among memberships they hold.

    from m_dpp_common.identity import IdentityClient, make_get_principal

    get_principal = make_get_principal(client=IdentityClient())
"""

from m_dpp_common.auth.acting_organisation import (
    ACTING_ORGANISATION_HEADER,
    acting_organisation,
)
from m_dpp_common.auth.bearer import bearer_token
from m_dpp_common.auth.dev_identity import DEV_IDENTITY_HEADER, identity as dev_identity

__all__ = [
    "bearer_token",
    "dev_identity",
    "DEV_IDENTITY_HEADER",
    "acting_organisation",
    "ACTING_ORGANISATION_HEADER",
]
