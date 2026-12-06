/**
 * Every shared-ledger read and write calls this first.
 *
 * There is no sign-in yet, so the check allows the request. When accounts are
 * added, reject a missing session here. The desk screens do not need to change.
 * Do not put the server on the public internet until this requires a session.
 */
export function assertLedgerAccess(): void {
  // Intentionally open until login exists.
}
