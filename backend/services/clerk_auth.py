
import os
from functools import lru_cache
from pathlib import Path

import jwt
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

# Load backend environment variables
BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

CLERK_ISSUER = os.getenv("CLERK_ISSUER")
CLERK_JWKS_URL = os.getenv("CLERK_JWKS_URL")

AUTHORIZED_PARTIES = [
    party.strip().rstrip("/")
    for party in os.getenv("CLERK_AUTHORIZED_PARTIES", "").split(",")
    if party.strip()
]

# Clerk session tokens can be issued a moment ahead of the backend clock.
# A small leeway avoids rejecting valid tokens with ImmatureSignatureError.
CLERK_JWT_LEEWAY_SECONDS = int(
    os.getenv("CLERK_JWT_LEEWAY_SECONDS", "30")
)

if not CLERK_ISSUER or not CLERK_JWKS_URL:
    raise ValueError("Clerk authentication configuration is missing!")


@lru_cache(maxsize=1)
def get_jwks_client():
    return PyJWKClient(CLERK_JWKS_URL)


security = HTTPBearer()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    token = credentials.credentials

    try:
        # Retrieve Clerk signing key
        signing_key = get_jwks_client().get_signing_key_from_jwt(token)

        # Verify token
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            issuer=CLERK_ISSUER,
            leeway=CLERK_JWT_LEEWAY_SECONDS,
            options={
                "require": ["exp", "iat", "iss", "sub"]
            }
        )

        # Verify authorized frontend
        if AUTHORIZED_PARTIES:
            authorized_party = payload.get("azp")

            if authorized_party not in AUTHORIZED_PARTIES:
                print("Invalid authorized party:", authorized_party)

                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid token origin."
                )

        clerk_user_id = payload.get("sub")

        if not clerk_user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication token."
            )

        return {
            "clerk_user_id": clerk_user_id,
            "claims": payload
        }

    except HTTPException:
        raise

    except jwt.ExpiredSignatureError:
        print("Clerk authentication error: Token expired.")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired."
        )

    except jwt.InvalidTokenError as error:
        print("Clerk JWT verification error:", repr(error))
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token."
        )

    except Exception as error:
        print(
            "Clerk authentication error:",
            type(error).__name__,
            repr(error)
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unable to verify authentication token."
        )
