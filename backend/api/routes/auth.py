from pydantic import BaseModel, EmailStr, Field
from fastapi import APIRouter, HTTPException
from services.supabase_client import supabase


# 1. Signup request validation
class SignupRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8)


# 2. Create authentication router
router = APIRouter(prefix="/auth", tags=["Authentication"])


# 3. Signup endpoint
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