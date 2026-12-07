"use client";

import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { useOneRoomAccess } from "@/lib/one-room";

/** Opens this customer's One Room chat. Only shown to people who can enter. */
export function OneRoomLink({ customerId }: { customerId: string }) {
  const { data } = useOneRoomAccess();
  if (!data?.features.length) return null;
  return (
    <Link href={`/crm/one-room?customer=${customerId}`} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-400 md:min-h-8">
      <MessagesSquare className="size-4 shrink-0" aria-hidden /> Open in One Room
    </Link>
  );
}
