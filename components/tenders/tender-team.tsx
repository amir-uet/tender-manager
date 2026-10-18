// =====================================================================
//  components/tenders/tender-team.tsx
//  "Team" card on the tender Overview: the owner plus colleagues
//  working on the bid. Owners, managers and admins can add or remove
//  people; everyone else just sees the list.
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { addTeamMember, removeTeamMember } from "@/app/(app)/tenders/team-actions";
import { getInitials } from "@/lib/roles";

type Person = { id: string; name: string; email: string };

type Props = {
  tenderId: string;
  owner: Person | null;
  members: Person[];
  candidates: Person[]; // people who could be added (not yet on the team)
  canManage: boolean;
};

export function TenderTeam({ tenderId, owner, members, candidates, canManage }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null); // which row is saving
  const [isPending, startTransition] = useTransition();

  const candidateItems = Object.fromEntries(candidates.map((c) => [c.id, c.name]));

  function run(action: () => Promise<{ ok: boolean; message?: string; error?: string }>, id: string) {
    setBusyId(id);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        toast.success(result.message);
        setSelected(null);
        router.refresh();
      } else {
        toast.error(result.error);
      }
      setBusyId(null);
    });
  }

  return (
    <section aria-labelledby="team-heading" className="rounded-lg border bg-background p-5">
      <h2 id="team-heading" className="mb-3 text-base font-semibold">Team</h2>

      <ul className="space-y-3">
        {owner ? (
          <PersonRow person={owner} label="Owner" />
        ) : (
          <li className="text-sm text-muted-foreground">No owner assigned.</li>
        )}
        {members.map((m) => (
          <PersonRow
            key={m.id}
            person={m}
            label="Team member"
            action={
              canManage && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${m.name} from the team`}
                  disabled={isPending && busyId === m.id}
                  onClick={() => run(() => removeTeamMember(tenderId, m.id), m.id)}
                >
                  <X className="size-4" aria-hidden />
                </Button>
              )
            }
          />
        ))}
      </ul>

      {members.length === 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Add colleagues so they can edit this tender and, later, its tasks and documents.
        </p>
      )}

      {/* Add someone: dropdown + button */}
      {canManage && candidates.length > 0 && (
        <div className="mt-4 flex gap-2 border-t pt-4">
          <Select items={candidateItems} value={selected} onValueChange={(v) => setSelected(typeof v === "string" ? v : null)}>
            <SelectTrigger aria-label="Person to add" className="min-w-0 flex-1">
              <SelectValue placeholder="Choose a colleague" />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            disabled={!selected || (isPending && busyId === "add")}
            onClick={() => selected && run(() => addTeamMember(tenderId, selected), "add")}
          >
            <UserPlus className="size-4" aria-hidden />
            Add
          </Button>
        </div>
      )}
    </section>
  );
}

// Avatar + name + label (+ optional remove button)
function PersonRow({ person, label, action }: { person: Person; label: string; action?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
        {getInitials(person.name, person.email)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{person.name}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
      {action}
    </li>
  );
}
