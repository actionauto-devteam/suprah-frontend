"use client";

export function WorkspaceBootFallback({
  onRetry,
}: {
  onRetry: () => void;
}) {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground"
      role="alert"
    >
      <p className="font-mono text-xs font-bold uppercase tracking-[0.28em] text-muted-foreground">
        Suprah
      </p>
      <h1 className="text-xl font-semibold tracking-tight">Workspace is taking longer than usual</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Sign-in or dealership data did not finish loading. Retry to reconnect, or reload the page.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          onClick={onRetry}
        >
          Retry
        </button>
        <button
          type="button"
          className="rounded-md border border-border px-4 py-2 text-sm font-medium"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    </div>
  );
}
