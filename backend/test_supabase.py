from services.supabase_client import supabase

try:
    response = supabase.auth.get_session()
    print("Supabase client initialized successfully!")
    print("Connection configuration looks good.")

except Exception as e:
    print("Supabase test failed:", e)