import { createFileRoute } from "@tanstack/react-router";

import { useState } from "react";

import { PageHeader } from "@/components/PageHeader";

import { Label } from "@/components/ui/label";

import { Switch } from "@/components/ui/switch";

import { Loader2 } from "lucide-react";

import { useUIStore } from "@/store/uiStore";

export const Route = createFileRoute("/app/platform")({
  component: PlatformPage,
});

//
// COLORS
//

const SWATCHES = [
  {
    hue: 262,
    label: "Indigo",
  },

  {
    hue: 220,
    label: "Blue",
  },

  {
    hue: 280,
    label: "Purple",
  },

  {
    hue: 320,
    label: "Rose",
  },

  {
    hue: 200,
    label: "Cyan",
  },

  {
    hue: 30,
    label: "Orange",
  },
];

function PlatformPage() {
  //
  // UI STORE
  //

  const {
    primaryHue,

    setPrimaryHue,

    theme,

    toggleTheme,
  } = useUIStore();

  //
  // STATES
  //

  const [loading, setLoading] = useState(false);

  return (
    <>
      <PageHeader
        title="Platform Settings"
        description="Manage global Quiz configuration"
      />

      {loading ? (
        <div className="mt-10 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
            {/* THEME */}

            <div className="rounded-2xl border bg-card p-5 shadow-card">
              <h3 className="font-semibold">Theme Settings</h3>

              <p className="text-xs text-muted-foreground">
                Customize dashboard appearance
              </p>

              <div className="mt-4 flex items-center justify-between rounded-xl border p-3">
                <div>
                  <p className="text-sm font-medium">Dark Mode</p>

                  <p className="text-xs text-muted-foreground">
                    Reduce glare in low-light spaces
                  </p>
                </div>

                <Switch
                  checked={theme === "dark"}
                  onCheckedChange={() => toggleTheme()}
                />
              </div>

              <div className="mt-5">
                <Label className="text-sm">Primary Color</Label>
                <div className="mt-3 flex flex-wrap gap-3">
                  {SWATCHES.map((s) => (
                    <button
                      key={s.hue}
                      onClick={() => {
                        //
                        // SAVE + APPLY COLOR
                        //

                        setPrimaryHue(s.hue);
                      }}
                      className="flex flex-col items-center gap-1"
                    >
                      <span
                        className={`block h-10 w-10 rounded-full ring-2 transition-all ${
                          primaryHue === s.hue
                            ? "ring-foreground"
                            : "ring-transparent"
                        }`}
                        style={{
                          background: `oklch(0.62 0.22 ${s.hue})`,
                        }}
                      />

                      <span className="text-[10px] text-muted-foreground">
                        {s.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
