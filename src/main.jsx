import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import Admin from "./Admin.jsx";
import PortfolioSite from "./PortfolioSite.jsx";
import "./styles.css";

function PublicOrAdminPortfolio() {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/.netlify/functions/admin-auth", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((session) => {
        if (active && session?.authenticated) {
          setIsAdmin(true);
        }
      })
      .catch(() => {
        // Public site continues rendering normally if session check fails.
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PortfolioSite
      isAdmin={isAdmin}
      onSignedOut={() => setIsAdmin(false)}
    />
  );
}

const CurrentPage =
  window.location.pathname.replace(/\/+$/, "") === "/admin"
    ? Admin
    : PublicOrAdminPortfolio;

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <CurrentPage />
  </React.StrictMode>,
);
