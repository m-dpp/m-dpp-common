"""The identity source: a bearer token from the identity provider.

It answers *who is this request?* with proof: an access token the person
obtained by signing in (Keycloak today; any OpenID Connect provider tomorrow).
It is the only answer there is — a request without one is anonymous.

**This module only CARRIES the token; it does not validate it.** Validation
happens in one place, m-dpp-identity, which every app already asks on every
request that needs a principal. An app backend forwards the token it was given
and gets a principal — or a 401 — back. That keeps the provider's address, its
signing keys and its quirks out of the apps entirely: swapping the provider, or
adding a second one, changes identity and nothing else.
"""

from fastapi import Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

_bearer = HTTPBearer(
    auto_error=False,
    scheme_name="AccessToken",
    description="An access token from the identity provider (sign in through the app).",
)


async def bearer_token(
    credentials: HTTPAuthorizationCredentials | None = Security(_bearer),
) -> str | None:
    """The request's access token, or None when it carries none."""
    if credentials is None:
        return None
    token = credentials.credentials.strip()
    return token or None
