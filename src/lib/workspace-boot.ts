/** Hard cap so the 2027 workspace loader cannot sit on screen forever. */
export const WORKSPACE_BOOT_TIMEOUT_MS = 15000;

export function shouldHoldWorkspaceBoot(input: {
  hasResolvedOrgAccess: boolean;
  isCustomer: boolean;
  isDriver: boolean;
  organization: unknown;
  isEmployee: boolean;
  isSuperAdmin: boolean;
  isRedirecting: boolean;
  authIndeterminate: boolean;
}): boolean {
  return (
    !input.hasResolvedOrgAccess
    || input.isCustomer
    || input.isDriver
    || (!input.organization && input.isEmployee && !input.isSuperAdmin)
    || input.isRedirecting
    || input.authIndeterminate
  );
}

export type WorkspaceBootScreen = "loader" | "fallback" | "ready";

/**
 * Fallback is only a waiting screen. If auth/org later resolves, hold becomes
 * false and the workspace opens without a Retry click.
 */
export function workspaceBootScreen(hold: boolean, timedOut: boolean): WorkspaceBootScreen {
  if (!hold) return "ready";
  return timedOut ? "fallback" : "loader";
}
