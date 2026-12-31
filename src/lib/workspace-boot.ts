/** Hard cap so the 2027 workspace loader cannot sit on screen forever. */
export const WORKSPACE_BOOT_TIMEOUT_MS = 8000;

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
