
import os
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise ValueError("Supabase URL or key is missing from .env")

try:
    supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
    print("Supabase client initialized successfully!")

    response = supabase.table("documents").select("*").limit(1).execute()
    print("Supabase connection successful!")
    print("Response:", response.data)

except Exception as e:
    print("Supabase connection failed!")
    print("Error:", e)
