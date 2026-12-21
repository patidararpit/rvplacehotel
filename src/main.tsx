// src/main.tsx

import { RouterProvider } from "@tanstack/react-router";
import React from "react";
import ReactDOM from "react-dom/client";

import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";

import { getRouter } from "./router";
import { loadFaviconFromStorage } from "./store/favicon";
import "./styles.css";

// ───🔥 Load favicon from localStorage on app start ──────────────────────
loadFaviconFromStorage();

// ─── 🔥 Listen for localStorage changes (cross-tab) ──────────────────────
window.addEventListener("storage", (e) => {
  if (e.key === "hotel-user") {
    loadFaviconFromStorage();
  }
});

// ─── 🔥 Listen for custom event (same tab) ──────────────────────────────
window.addEventListener("localStorageUpdate", () => {
  loadFaviconFromStorage();
});

// ─── 🔥 Also listen for user store updates ──────────────────────────────
// This will catch updates from Zustand
window.addEventListener("userUpdated", () => {
  loadFaviconFromStorage();
});

const router = getRouter();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
    <Analytics />
    <SpeedInsights />
  </React.StrictMode>,
);
