import { logClientError } from "@/lib/api-error";
// src/utils/favicon.ts

/**
 * Update favicon dynamically
 */
export const updateFavicon = (logoUrl: string) => {
  if (!logoUrl) return;

  try {
    // Update favicon
    const favicon = document.querySelector(
      "#dynamic-favicon",
    ) as HTMLLinkElement;
    if (favicon) {
      favicon.href = logoUrl;
    }
  } catch (error) {
    logClientError("Dashboard operation failed", error);
  }
};

/**
 * Load favicon from localStorage on app start
 */
export const loadFaviconFromStorage = () => {
  try {
    const hotelLogo = localStorage.getItem("hotel-logo");
    if (hotelLogo) {
      updateFavicon(hotelLogo);
      return;
    }

    const userData = localStorage.getItem("hotel-user");
    if (!userData) return;

    const user = JSON.parse(userData);
    const logo = user?.avatar || user?.hotelLogo || null;

    if (logo) {
      updateFavicon(logo);
    }
  } catch (error) {
    logClientError("Dashboard operation failed", error);
  }
};
