"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Car, CreditCard, Handshake, Loader2, MapPin, Truck, User } from "lucide-react";
import { toast } from "sonner";
import { StartDealButton } from "@/components/leads/StartDealButton";
import { VehiclePicker } from "@/components/leads/VehiclePicker";
import { Button } from "@/components/ui/button";
import { roomRequest, useRoomKey, visitTime, type RoomCar, type RoomDetails, type RoomMe, type RoomVisit, type RoomVisitCar } from "@/lib/one-room";
import { userErrorMessage } from "@/lib/user-error";
import { PaymentButton } from "./Payments";
import { PrepStatus } from "./PrepStatus";

const STATUSES: Record<string, string> = { scheduled: "Scheduled", confirmed: "Confirmed", completed: "Completed", "no-show": "Didn't come" };

/** The customer's visits, vehicles, deals and payments, as far as this person may see them. */
export function VisitDetails({ room, me }: { room: RoomDetails; me: RoomMe }) {
  const canSee = (feature: RoomMe["features"][number]) => me.features.includes(feature);
  return (
    <div className="space-y-6 text-[15px]">
      <Section icon={CalendarDays} title="Visits">
        {room.visits.length ? (
          room.visits.map((visit) => <Visit key={visit.id} visit={visit} room={room} me={me} />)
        ) : (
          <p className="text-muted-foreground">No upcoming visits.</p>
        )}
        {canSee("crm") && room.leadId && (
          <Button asChild variant="outline" className="h-11 w-full md:h-9">
            <Link href={`/crm/leads?leadId=${room.leadId}`}>Open in the CRM</Link>
          </Button>
        )}
      </Section>
      {(canSee("dealDesk") || canSee("crm")) && (
        <Section icon={Handshake} title="Deals">
          {room.deals.map((deal) => (
            <Link key={deal.id} href={`/crm/deal-desk/${deal.id}`} className="block rounded-lg border border-border bg-card p-3 hover:bg-muted">
              <span className="block font-semibold">Deal #{deal.number}</span>
              <span className="block text-sm text-muted-foreground">{deal.stage}</span>
            </Link>
          ))}
          {canSee("dealDesk") && !room.deals.length && <p className="text-muted-foreground">No deals to show.</p>}
          {room.leadId && <StartDealButton leadId={room.leadId} />}
        </Section>
      )}
      {me.finance && room.payments && (
        <Section icon={CreditCard} title="Payments">
          {room.payments.length ? (
            room.payments.map((payment) => <PaymentButton key={payment.id} payment={payment} />)
          ) : (
            <p className="text-muted-foreground">No SuprahPay payments for this customer yet. Requests sent from their lead show here.</p>
          )}
        </Section>
      )}
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof Car; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="flex items-center gap-1.5 text-base font-semibold">
        <Icon className="size-4 text-emerald-700 dark:text-emerald-400" aria-hidden /> {title}
      </h3>
      {children}
    </section>
  );
}

function Visit({ visit, room, me }: { visit: RoomVisit; room: RoomDetails; me: RoomMe }) {
  const queryClient = useQueryClient();
  const chatKey = useRoomKey("thread");
  const choose = useMutation({
    mutationFn: (vehicleId: string) => roomRequest<RoomCar>(`/appointments/${visit.id}/vehicle`, "put", { vehicleId }),
    onSuccess: (car) => {
      // Shows straight away; its prep and transfer follow in a moment.
      queryClient.setQueriesData<RoomDetails>({ queryKey: chatKey }, (data) =>
        data && { ...data, visits: data.visits.map((entry) => (entry.id === visit.id ? { ...entry, cars: [{ ...car, prep: null }] } : entry)) });
      toast.success("Vehicle saved. The lot techs are being asked to prepare it.");
    },
    onError: (error) => toast.error(userErrorMessage(error, "save this vehicle")),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["one-room"] }),
  });
  const suggested = !visit.cars.length && room.suggestedCar;

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-3">
      <div>
        <p className="text-base font-semibold">{visitTime(visit.startTime)}</p>
        <p className="text-sm text-muted-foreground">{STATUSES[visit.status] || visit.status}</p>
        {visit.location && <Fact icon={MapPin}>{visit.location}</Fact>}
        {visit.salesperson && <Fact icon={User}>{visit.salesperson}</Fact>}
      </div>
      {visit.cars.map((car) => (
        <VisitCar key={car.id} car={car} canConfirm={me.features.includes("lot")} />
      ))}
      {!visit.cars.length && <p className="text-sm text-muted-foreground">No vehicle chosen yet. Prep starts once one is.</p>}
      {/* The CRM is where a visit with several vehicles is edited. */}
      {visit.canChooseCar && visit.cars.length < 2 && (
        <div className="flex flex-wrap items-center gap-2">
          {suggested && (
            <Button variant="outline" className="h-auto min-h-11 w-full whitespace-normal py-1.5 md:min-h-9" onClick={() => choose.mutate(suggested.id)} disabled={choose.isPending}>
              {choose.isPending && <Loader2 className="animate-spin" aria-hidden />} Use {carText(suggested)}
            </Button>
          )}
          <span className="text-sm text-muted-foreground">{visit.cars.length ? "Different vehicle?" : "Choose a vehicle:"}</span>
          <VehiclePicker currentVehicleId={visit.cars[0]?.id} hasVehicle={visit.cars.length > 0} onPick={async (vehicleId) => void (await choose.mutateAsync(vehicleId))} />
        </div>
      )}
    </div>
  );
}

function VisitCar({ car, canConfirm }: { car: RoomVisitCar; canConfirm: boolean }) {
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p className="flex items-start gap-1.5 font-medium [overflow-wrap:anywhere]">
        <Car className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden /> {carText(car)}
      </p>
      {car.prep && <PrepStatus prep={car.prep} vehicle={car.name} canConfirm={canConfirm} />}
      {car.transfer ? (
        <Link href="/crm/transfers" className="flex items-start gap-1.5 text-sm font-medium underline underline-offset-2">
          <Truck className="mt-0.5 size-4 shrink-0" aria-hidden /> {car.transfer.text}
        </Link>
      ) : car.transfer === null && (
        <Button asChild variant="outline" className="h-11 w-full md:h-9">
          <Link href={`/crm/transfers?${new URLSearchParams({ request: "1", ref: car.stock || "", label: car.name })}`}>
            <Truck aria-hidden /> Request a Transfer
          </Link>
        </Button>
      )}
    </div>
  );
}

function Fact({ icon: Icon, children }: { icon: typeof Car; children: React.ReactNode }) {
  return (
    <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden /> {children}
    </p>
  );
}

const carText = (car: RoomCar) => [car.name, car.stock && `Stock ${car.stock}`].filter(Boolean).join(" · ");
