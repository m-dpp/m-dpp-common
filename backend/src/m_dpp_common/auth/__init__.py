"""The auth seam — the request headers that say *who* and *on whose behalf*.

Principal RESOLUTION lives in :mod:`m_dpp_common.identity`. What is in this
package are the two request-scoped sources it resolves *from*:

    access token (Authorization: Bearer)  →  who is this request?   PROVED
    acting organisation (X-Acting-Org)    →  on whose behalf?       CHOSEN

An app forwards both to m-dpp-identity and interprets neither: identity
validates the token, and refuses an organisation the person is not a member of.

**There is no other way to be somebody.** A development header that let a
request simply name a subject existed until December 2026 and was removed: one
identity source means one thing to reason about, and nothing that has to be
remembered to be switched off on a server. A demo is used by signing in as its
seeded people, like any installation.

    from m_dpp_common.identity import IdentityClient, make_get_principal

    get_principal = make_get_principal(client=IdentityClient())
"""

from m_dpp_common.auth.acting_organisation import (
    ACTING_ORGANISATION_HEADER,
    acting_organisation,
)
from m_dpp_common.auth.bearer import bearer_token

__all__ = [
    "bearer_token",
    "acting_organisation",
    "ACTING_ORGANISATION_HEADER",
]
