import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@clerk/react";

export default function SsoCallback() {
  const navigate = useNavigate();
  const { isSignedIn, isLoaded } = useAuth();

  // After Google (or GitHub) OAuth redirects back here from Clerk, the
  // session is already active. Finish the flow by sending the user to the
  // dashboard instead of leaving them on an empty callback page.
  useEffect(() => {
    if (!isLoaded) return;
    if (isSignedIn) {
      navigate("/dashboard", { replace: true });
    }
  }, [isLoaded, isSignedIn, navigate]);

  return null;
}
