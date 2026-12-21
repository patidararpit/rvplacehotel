//
// store/uiStore.ts
//

import { create } from "zustand";

import { persist } from "zustand/middleware";

//
// TYPES
//

interface UIState {
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  theme: "light" | "dark";
  primaryHue: number;

  toggleSidebar: () => void;
  setMobileSidebar: (open: boolean) => void;
  toggleTheme: () => void;
  setPrimaryHue: (hue: number) => void;
}

//
// APPLY THEME
//

const applyTheme = (theme: "light" | "dark") => {
  document.documentElement.classList.remove("light", "dark");
  document.documentElement.classList.add(theme);
};

//
// APPLY COLORS
//

const applyThemeColors = (hue: number) => {
  document.documentElement.style.setProperty(
    "--primary",
    `oklch(0.62 0.22 ${hue})`,
  );

  document.documentElement.style.setProperty(
    "--primary-glow",
    `oklch(0.72 0.18 ${hue + 10})`,
  );

  document.documentElement.style.setProperty(
    "--ring",
    `oklch(0.62 0.22 ${hue})`,
  );

  document.documentElement.style.setProperty(
    "--sidebar-primary",
    `oklch(0.62 0.22 ${hue})`,
  );

  document.documentElement.style.setProperty(
    "--sidebar-ring",
    `oklch(0.62 0.22 ${hue})`,
  );

  document.documentElement.style.setProperty(
    "--chart-1",
    `oklch(0.62 0.22 ${hue})`,
  );

  document.documentElement.style.setProperty(
    "--gradient-hero",
    `linear-gradient(
      135deg,
      oklch(0.62 0.22 ${hue}),
      oklch(0.68 0.18 ${hue + 40})
    )`,
  );
};

//
// STORE
//

export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      //
      // SIDEBAR
      //

      sidebarCollapsed: false,
      mobileSidebarOpen: false,

      //
      // THEME
      //

      theme: "light",

      //
      // DEFAULT COLOR
      // MUST MATCH SWATCHES
      //

      primaryHue: 262,

      //
      // TOGGLE SIDEBAR
      //

      toggleSidebar: () =>
        set((s) => ({
          sidebarCollapsed: !s.sidebarCollapsed,
        })),

      //
      // MOBILE SIDEBAR
      //

      setMobileSidebar: (open) =>
        set({
          mobileSidebarOpen: open,
        }),

      //
      // TOGGLE THEME
      //

      toggleTheme: () => {
        const nextTheme = get().theme === "light" ? "dark" : "light";

        //
        // APPLY THEME
        //

        applyTheme(nextTheme);

        //
        // UPDATE STATE
        //

        set({
          theme: nextTheme,
        });
      },

      //
      // SET PRIMARY COLOR
      //

      setPrimaryHue: (hue) => {
        //
        // APPLY COLORS
        //

        applyThemeColors(hue);

        //
        // UPDATE STATE
        //

        set({
          primaryHue: hue,
        });
      },
    }),

    {
      name: "quizdash-ui",

      //
      // REHYDRATE
      //

      onRehydrateStorage: () => (state) => {
        //
        // APPLY THEME
        //

        applyTheme(state?.theme || "light");

        //
        // APPLY COLORS
        //

        applyThemeColors(state?.primaryHue || 262);
      },
    },
  ),
);
