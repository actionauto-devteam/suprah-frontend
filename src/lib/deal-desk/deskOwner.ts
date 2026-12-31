/**
 * Desk owner visibility. The desk owner is `deal.reviewer`, separate from the
 * Finance Manager. The Deal Desk setting `showDeskOwner` is off by default:
 * the queue, deal page and filters then show / key off the Finance Manager
 * instead. Turning the setting on brings the desk owner back (no data changes).
 */
export function deskOwnerShown(boot: { settings?: { showDeskOwner?: boolean } } | null | undefined): boolean {
  return boot?.settings?.showDeskOwner === true;
}

/** People whose deals a member filter / "my deals" match includes. */
export function dealPeopleIds(
  d: { salesperson?: { id?: string } | null; createdBy?: { id?: string } | null; reviewer?: { id?: string } | null; financeManager?: { id?: string } | null },
  showDeskOwner: boolean,
): (string | undefined)[] {
  return [d.salesperson?.id, d.createdBy?.id, ...(showDeskOwner ? [d.reviewer?.id] : []), d.financeManager?.id];
}
