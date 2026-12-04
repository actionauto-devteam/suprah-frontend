import { Users } from "lucide-react";
import { Avatar } from "@/components/leads/atomic/Avatar";

/** Someone's initials, like in the CRM's leads. The Team chat has an icon. */
export function Face({ name, team }: { name: string; team?: boolean }) {
  const [first, ...rest] = name.trim().split(" ");
  return (
    <span aria-hidden className="shrink-0">
      {team ? (
        <span className="flex size-9 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-400">
          <Users className="size-4" />
        </span>
      ) : (
        <Avatar first={first} last={rest.at(-1)} />
      )}
    </span>
  );
}
