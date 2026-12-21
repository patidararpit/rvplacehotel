import { checkForceLogoutStatus } from "@/services/Serviceconnection";
import { useEffect, useState } from "react";

export function useAuthSession() {
  const [authenticated, setAuthenticated] = useState(
    () =>
      Boolean(localStorage.getItem("hotel-auth")) && !checkForceLogoutStatus(),
  );
  useEffect(() => {
    const update = () =>
      setAuthenticated(
        Boolean(localStorage.getItem("hotel-auth")) &&
          !checkForceLogoutStatus(),
      );
    window.addEventListener("TOKEN_EXPIRED", update);
    window.addEventListener("localStorageUpdate", update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener("TOKEN_EXPIRED", update);
      window.removeEventListener("localStorageUpdate", update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return authenticated;
}
