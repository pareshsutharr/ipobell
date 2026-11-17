// The registrar's own id for an IPO (public.registrar_issue_refs), entered by the team for registrars whose
// allotment lookup needs it. Today that is KFintech: with the id stored, the app checks allotment directly;
// without it, the app opens the registrar's own page.

/** Registrars whose lookup uses a stored issue id. Keep in step with SWITCHED_DRIVERS in supabase/functions/_shared/registrars.ts. */
export const ISSUE_ID_DRIVERS = ["kfintech"] as const;

export function needsIssueId(driver: string | null | undefined): boolean {
  return (ISSUE_ID_DRIVERS as readonly string[]).includes((driver ?? "").toLowerCase());
}

/** The id as it will be stored, or null if it is not one. Same rule as the database and the server function. */
export function cleanIssueId(input: string): string | null {
  const s = (input ?? "").trim();
  return /^[A-Za-z0-9_-]{1,40}$/.test(s) ? s : null;
}

export function issueIdProblem(input: string): string | null {
  const s = (input ?? "").trim();
  if (!s) return "Enter the issue ID.";
  if (!cleanIssueId(s)) return "The issue ID may contain only letters, digits, hyphens and underscores (up to 40 characters).";
  return null;
}

export function issueIdError(message: string): string {
  if (/registrar_issue_refs|schema cache|42P01/i.test(message)) return "This is not set up on the server yet (the database migration has not been applied).";
  if (/row-level security|permission denied/i.test(message)) return "Only admins can change this.";
  if (/registrar_issue_refs_client_id_check|check constraint/i.test(message)) return "That issue ID was not accepted. Check it and try again.";
  return "Couldn't save. Please try again.";
}
