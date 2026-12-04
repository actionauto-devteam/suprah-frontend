import type { LucideIcon } from "lucide-react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";

/** One Room's tabs, highlighted like My Loads, Quotes and Board in Transportation. */
export function RoomTabsList({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <TabsList aria-label={label} className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl border border-border/50 bg-background/60 p-1">
      {children}
    </TabsList>
  );
}

export function RoomTab({ value, icon: Icon, children }: { value: string; icon: LucideIcon; children: React.ReactNode }) {
  return (
    <TabsTrigger
      value={value}
      className="h-full min-h-12 min-w-0 flex-col gap-1 whitespace-normal rounded-lg text-[11px] font-black uppercase leading-tight tracking-wider text-muted-foreground data-[state=inactive]:hover:bg-muted/50 data-[state=inactive]:hover:text-foreground data-[state=active]:border-emerald-500/30 data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-700 data-[state=active]:shadow-none dark:data-[state=active]:border-emerald-500/30 dark:data-[state=active]:bg-emerald-500/10 dark:data-[state=active]:text-emerald-400"
    >
      <Icon className="size-3.5" aria-hidden />
      <span>{children}</span>
    </TabsTrigger>
  );
}
