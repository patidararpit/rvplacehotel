import type { NormalizedApiError } from "@/lib/api-error";

export function ApiErrorAlert({
  error,
  onRetry,
}: {
  error: NormalizedApiError | null;
  onRetry?: () => void;
}) {
  if (!error || error.kind === "cancelled") return null;
  return (
    <div
      role="alert"
      aria-live="polite"
      className="my-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
    >
      <p>{error.message}</p>
      {onRetry && (
        <button
          type="button"
          className="mt-2 font-semibold underline"
          onClick={onRetry}
        >
          Try again
        </button>
      )}
    </div>
  );
}
