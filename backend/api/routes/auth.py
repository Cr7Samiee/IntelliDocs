
from pydantic import BaseModel, EmailStr, Field
from fastapi import APIRouter, HTTPException, Header
from services.supabase_client import supabase


# Request Models

class SignupRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)


# Authentication Router

router = APIRouter(prefix="/auth", tags=["Authentication"])


# Signup

@router.post("/signup")
def signup(data: SignupRequest):
    try:
        response = supabase.auth.sign_up({
            "email": data.email,
            "password": data.password,
            "options": {
                "data": {
                    "full_name": data.full_name
                }
            }
        })

        return {
            "message": "Registration successful!",
            "user_id": response.user.id if response.user else None,
            "confirmation_required": response.session is None
        }

    except Exception as e:
        print("SUPABASE SIGNUP ERROR:", repr(e))

        raise HTTPException(
            status_code=400,
            detail="Registration failed. Check backend logs."
        )


# Login

@router.post("/login")
def login(data: LoginRequest):
    try:
        response = supabase.auth.sign_in_with_password({
            "email": data.email,
            "password": data.password
        })

        return {
            "message": "Login successful!",
            "user": {
                "id": response.user.id,
                "email": response.user.email
            } if response.user else None,
            "access_token": response.session.access_token if response.session else None,
            "refresh_token": response.session.refresh_token if response.session else None
        }

    except Exception as e:
        print("SUPABASE LOGIN ERROR:", repr(e))

        raise HTTPException(
            status_code=401,
            detail="Invalid email or password."
        )


# Get Current User

@router.get("/me")
def get_current_user(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Authentication token is missing."
        )

    token = authorization.split(" ", 1)[1]

    try:
        response = supabase.auth.get_user(token)

        if not response.user:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token."
            )

        return {
            "id": response.user.id,
            "email": response.user.email,
            "full_name": response.user.user_metadata.get("full_name")
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token."
        )


# Logout

@router.post("/logout")
def logout():
    return {
        "message": "Logout should be performed by clearing the user's stored authentication tokens."
    }
