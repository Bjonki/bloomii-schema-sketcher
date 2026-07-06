"""Authentication + principal resolution.

Prefers Microsoft Entra ID bearer tokens. For local development a static dev
token (from env, never hardcoded) is accepted when ALLOW_DEV_TOKEN is set. When
no auth is configured the backend runs in anonymous local mode. The frontend
never holds Azure secrets — only a short-lived user bearer token.
"""

from __future__ import annotations

from dataclasses import dataclass

from fastapi import Depends, Header

from .config import Settings, get_settings


@dataclass
class Principal:
    id: str
    auth_mode: str  # entra_id | dev_token | anonymous
    display_name: str | None = None


def _parse_bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def _validate_entra_token(token: str, settings: Settings) -> Principal | None:
    """Validate an Entra ID JWT. Requires tenant configuration + PyJWT/jwks.

    Kept dependency-light: when validation libraries or tenant config are absent
    this returns None and the caller falls back to dev/anonymous handling. A
    production deployment should validate signature, audience, issuer and expiry.
    """
    if not settings.azure_tenant_id:
        return None
    try:
        import jwt  # type: ignore
        from jwt import PyJWKClient  # type: ignore
    except ImportError:
        return None
    try:
        jwks_url = f"https://login.microsoftonline.com/{settings.azure_tenant_id}/discovery/v2.0/keys"
        signing_key = PyJWKClient(jwks_url).get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=settings.azure_client_id,
            options={"require": ["exp", "iss"]},
        )
        subject = str(claims.get("oid") or claims.get("sub") or "unknown")
        name = claims.get("name") or claims.get("preferred_username")
        return Principal(id=subject, auth_mode="entra_id", display_name=name)
    except Exception:
        return None


def get_principal(
    authorization: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> Principal:
    """FastAPI dependency resolving the calling principal."""
    token = _parse_bearer(authorization)

    if token:
        entra = _validate_entra_token(token, settings)
        if entra is not None:
            return entra
        if settings.allow_dev_token and settings.dev_token and token == settings.dev_token:
            return Principal(id="dev-user", auth_mode="dev_token", display_name="Local Dev")

    # No/invalid token. In non-local environments this should be rejected by the
    # route; for local-first developer ergonomics we allow an anonymous actor.
    return Principal(id="anonymous", auth_mode="anonymous")


def current_auth_mode(settings: Settings) -> str:
    if settings.azure_tenant_id and settings.azure_client_id:
        return "entra_id"
    if settings.allow_dev_token and settings.dev_token:
        return "dev_token"
    return "anonymous"
