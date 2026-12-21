import { useEffect, useState } from "react";

export default function Loader({
  message,
  detail,
  contained = false,
}: { message?: string; detail?: string; contained?: boolean } = {}) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (message) return;
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) return prev;
        return prev + Math.random() * 15;
      });
    }, 400);

    return () => clearInterval(interval);
  }, [message]);

  if (message)
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className={`${contained ? "absolute" : "fixed"} inset-0 z-[10000] flex items-center justify-center bg-black/40 backdrop-blur-sm`}
      >
        <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-xl">
          <div
            aria-hidden="true"
            className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-muted border-t-primary"
          />
          <p className="font-semibold">{message}</p>
          {detail && (
            <p className="mt-2 text-sm text-muted-foreground">{detail}</p>
          )}
        </div>
      </div>
    );

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-white">
      <div className="flex flex-col items-center gap-6 w-[280px]">
        {/* Logo mark */}
        <div className="relative flex items-center justify-center">
          <div className="absolute h-20 w-20 rounded-full border border-neutral-200" />
          <div className="absolute h-20 w-20 rounded-full border-t-2 border-neutral-800 animate-spin" />
          <div className="h-12 w-12 rounded-full bg-neutral-900 flex items-center justify-center shadow-lg">
            <span className="text-white text-lg font-serif font-semibold tracking-wide">
              RB
            </span>
          </div>
        </div>

        {/* Brand text */}
        <div className="text-center">
          <h1 className="text-xl font-serif font-semibold text-neutral-900 tracking-wide">
            RB Palace
          </h1>
          <p className="mt-1 text-xs uppercase tracking-[0.2em] text-neutral-400 font-medium">
            Hotel Management
          </p>
        </div>

        {/* Progress bar */}
        <div className="w-full">
          <div className="h-[3px] w-full bg-neutral-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-neutral-900 rounded-full transition-all duration-500 ease-out"
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
          <div className="flex justify-between mt-2">
            <span className="text-[11px] text-neutral-400 tracking-wide">
              Preparing your workspace
            </span>
            <span className="text-[11px] text-neutral-500 font-medium tabular-nums">
              {Math.min(Math.round(progress), 100)}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
