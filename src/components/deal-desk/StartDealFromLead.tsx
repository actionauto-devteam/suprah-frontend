'use client';

/**
 * "Start deal" button for the Lead profile page.
 *
 * Drop it anywhere on the lead screen and pass what the lead already has:
 *
 *   import { StartDealFromLead } from '@/components/deal-desk/StartDealFromLead';
 *   <StartDealFromLead lead={{ id: lead._id, firstName: lead.firstName, lastName: lead.lastName,
 *       phone: lead.phone, email: lead.email, source: lead.source,
 *       vehicle: { vin: lead.vehicleVin, stock: lead.stockNumber, year: lead.year, make: lead.make, model: lead.model } }} />
 *
 * It opens the New Deal form with those fields filled in; the deal is linked
 * to the lead (customer.leadId) when it is saved. Map your Lead field names
 * in the props — every field is optional.
 */
import * as React from 'react';
import Link from 'next/link';
import { FilePlus2 } from 'lucide-react';
import { Button } from './ui';
import { salespersonIdFromLead, salespersonNameFromLead } from '@/lib/deal-desk/leadSalesperson';

export interface LeadForDeal {
  id?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  source?: string;
  assignedTo?: unknown;
  salesRep?: unknown;
  onlineRep?: unknown;
  salesRepName?: string;
  address?: { street?: string; city?: string; state?: string; zip?: string };
  vehicle?: { vin?: string; stock?: string; year?: number | string; make?: string; model?: string; trim?: string };
}

export function dealDeskUrlForLead(lead: LeadForDeal): string {
  const q = new URLSearchParams();
  const put = (k: string, v: unknown) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') q.set(k, String(v).trim());
  };
  put('leadId', lead.id);
  put('firstName', lead.firstName);
  put('lastName', lead.lastName);
  put('phone', lead.phone);
  put('email', lead.email);
  put('leadSource', lead.source);
  put('assignedTo', salespersonIdFromLead({ assignedTo: lead.assignedTo }));
  put('salesRep', salespersonIdFromLead({ salesRep: lead.salesRep }));
  put('onlineRep', salespersonIdFromLead({ onlineRep: lead.onlineRep }));
  put('salesRepName', lead.salesRepName || salespersonNameFromLead(lead));
  put('street', lead.address?.street);
  put('city', lead.address?.city);
  put('state', lead.address?.state);
  put('zip', lead.address?.zip);
  put('vin', lead.vehicle?.vin);
  put('stock', lead.vehicle?.stock);
  put('year', lead.vehicle?.year);
  put('make', lead.vehicle?.make);
  put('model', lead.vehicle?.model);
  put('trim', lead.vehicle?.trim);
  return `/crm/deal-desk/new?${q.toString()}`;
}

export function StartDealFromLead({ lead, label = 'Start deal', className }: { lead: LeadForDeal; label?: string; className?: string }) {
  return (
    <Link href={dealDeskUrlForLead(lead)} className={className}>
      <Button size="sm" icon={<FilePlus2 className="size-4" />}>{label}</Button>
    </Link>
  );
}
