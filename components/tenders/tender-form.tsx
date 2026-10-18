// =====================================================================
//  components/tenders/tender-form.tsx
//  The tender form, used for both:
//    mode="create"  → /tenders/new          (Step 2.2)
//    mode="edit"    → /tenders/<id>/edit    (Step 2.3)
//
//  - Text fields are read from the form when it's submitted
//  - Dropdowns (priority, currency, owner) live in React state
//  - Errors from the server appear under the field they belong to,
//    and nothing the person typed is lost
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "cn";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createTender, updateTender } from "@/app/(app)/tenders/actions";
import { APP_TIMEZONE } from "@/lib/config";
import {
  PRIORITY_LABELS,
  type Priority,
  type TenderActionResult,
  type TenderInput,
} from "@/lib/tender-input";

type FieldErrors = Extract<TenderActionResult, { ok: false }>["fieldErrors"];

export type TenderFormProps = {
  mode: "create" | "edit";
  tenderId?: string;   // required when mode = "edit"
  cancelHref: string;  // where "Cancel" goes
  // Starting values (suggested reference, default currency, ...)
  initial: {
    referenceNo: string;
    title?: string;
    clientName?: string;
    category?: string;
    description?: string;
    priority: Priority;
    estimatedValue?: string;
    currency: string;
    deadlineDate?: string;
    deadlineTime?: string;
    ownerId: string | null; // null = unassigned
  };
  currencies: string[];
  owners: { id: string; name: string }[]; // who can own a tender
  canChooseOwner: boolean;                 // false for members
  clientSuggestions: string[];             // existing client names
  categorySuggestions: string[];           // existing categories
};

export function TenderForm(props: TenderFormProps) {
  const { mode, tenderId, cancelHref, initial, currencies, owners, canChooseOwner, clientSuggestions, categorySuggestions } = props;
  const router = useRouter();

  const [priority, setPriority] = useState<Priority>(initial.priority);
  const [currency, setCurrency] = useState(initial.currency);
  const [ownerId, setOwnerId] = useState<string | null>(initial.ownerId);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Lookup tables so the closed dropdowns show labels, not raw values
  const ownerItems = Object.fromEntries(owners.map((o) => [o.id, o.name]));
  const currencyItems = Object.fromEntries(currencies.map((c) => [c, c]));

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const text = (name: string) => String(f.get(name) ?? "");

    const input: TenderInput = {
      referenceNo: text("referenceNo"),
      title: text("title"),
      clientName: text("clientName"),
      category: text("category"),
      description: text("description"),
      priority,
      estimatedValue: text("estimatedValue"),
      currency,
      deadlineDate: text("deadlineDate"),
      deadlineTime: text("deadlineTime"),
      ownerId,
    };

    setErrors({});
    setFormError(null);
    startTransition(async () => {
      const result =
        mode === "edit" && tenderId ? await updateTender(tenderId, input) : await createTender(input);
      if (result.ok) {
        toast.success(result.message);
        router.push(`/tenders/${result.id}`);
      } else {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-3xl space-y-8">
      {/* ---------------- About the tender ---------------- */}
      <section aria-labelledby="about-heading" className="space-y-5 rounded-lg border bg-background p-5 sm:p-6">
        <h2 id="about-heading" className="text-base font-semibold">About the tender</h2>

        <div className="grid gap-5 sm:grid-cols-[12rem_1fr]">
          <Field label="Reference" htmlFor="referenceNo" error={errors?.referenceNo} hint="Suggested: next number this year.">
            <Input id="referenceNo" name="referenceNo" defaultValue={initial.referenceNo} required aria-invalid={!!errors?.referenceNo} className="tabular-nums" />
          </Field>
          <Field label="Title" htmlFor="title" error={errors?.title}>
            <Input id="title" name="title" defaultValue={initial.title} placeholder="e.g. ERP implementation for logistics firm" required aria-invalid={!!errors?.title} />
          </Field>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Client" htmlFor="clientName" error={errors?.clientName}>
            <Input id="clientName" name="clientName" list="client-options" defaultValue={initial.clientName} autoComplete="off" required aria-invalid={!!errors?.clientName} />
            {/* Suggests clients already in the system, to keep names consistent */}
            <datalist id="client-options">
              {clientSuggestions.map((c) => <option key={c} value={c} />)}
            </datalist>
          </Field>
          <Field label="Category" optional htmlFor="category" error={errors?.category}>
            <Input id="category" name="category" list="category-options" defaultValue={initial.category} placeholder="e.g. Software, Consulting" autoComplete="off" />
            <datalist id="category-options">
              {categorySuggestions.map((c) => <option key={c} value={c} />)}
            </datalist>
          </Field>
        </div>

        <Field label="Description" optional htmlFor="description" error={errors?.description}>
          <Textarea id="description" name="description" defaultValue={initial.description} rows={4} placeholder="Scope, requirements, anything the team should know" />
        </Field>
      </section>

      {/* ---------------- Bid details ---------------- */}
      <section aria-labelledby="bid-heading" className="space-y-5 rounded-lg border bg-background p-5 sm:p-6">
        <h2 id="bid-heading" className="text-base font-semibold">Bid details</h2>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">
            Submission deadline <span className="font-normal text-muted-foreground">(optional)</span>
          </legend>
          <div className="flex flex-wrap gap-3">
            <Input type="date" name="deadlineDate" aria-label="Deadline date" defaultValue={initial.deadlineDate} className="w-44" aria-invalid={!!errors?.deadlineDate} />
            <Input type="time" name="deadlineTime" aria-label="Deadline time" defaultValue={initial.deadlineTime || "12:00"} className="w-32" aria-invalid={!!errors?.deadlineTime} />
          </div>
          <p className="text-xs text-muted-foreground">Time zone: {APP_TIMEZONE.replace("_", " ")}</p>
          <FieldErrorText message={errors?.deadlineDate || errors?.deadlineTime} />
        </fieldset>

        <div className="grid gap-5 sm:grid-cols-[1fr_8rem]">
          <Field label="Estimated value" optional htmlFor="estimatedValue" error={errors?.estimatedValue}>
            <Input id="estimatedValue" name="estimatedValue" inputMode="decimal" defaultValue={initial.estimatedValue} placeholder="e.g. 120000" className="tabular-nums" aria-invalid={!!errors?.estimatedValue} />
          </Field>
          <div className="space-y-2">
            <Label id="currency-label">Currency</Label>
            <Select items={currencyItems} value={currency} onValueChange={(v) => typeof v === "string" && setCurrency(v)}>
              <SelectTrigger aria-labelledby="currency-label" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {currencies.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label id="priority-label">Priority</Label>
            <Select items={PRIORITY_LABELS} value={priority} onValueChange={(v) => v && v in PRIORITY_LABELS && setPriority(v as Priority)}>
              <SelectTrigger aria-labelledby="priority-label" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PRIORITY_LABELS) as Priority[]).map((p) => (
                  <SelectItem key={p} value={p}>{PRIORITY_LABELS[p]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label id="owner-label">Owner</Label>
            <Select items={ownerItems} value={ownerId} onValueChange={(v) => typeof v === "string" && setOwnerId(v)} disabled={!canChooseOwner}>
              <SelectTrigger aria-labelledby="owner-label" className="w-full">
                <SelectValue placeholder="Unassigned" />
              </SelectTrigger>
              <SelectContent>
                {owners.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {!canChooseOwner && (
              <p className="text-xs text-muted-foreground">
                {mode === "create"
                  ? "You own the tenders you create. A manager can reassign it later."
                  : "Only a manager or admin can change the owner."}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ---------------- Save ---------------- */}
      {formError && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={isPending}>
          {mode === "create"
            ? isPending ? "Creating..." : "Create tender"
            : isPending ? "Saving..." : "Save changes"}
        </Button>
        <Link href={cancelHref} className={buttonVariants({ variant: "outline" })}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------
// Label + input + hint/error, laid out the same way everywhere
// ---------------------------------------------------------------------
function Field({
  label,
  htmlFor,
  optional,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={htmlFor}>
        {label}
        {optional && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
      </Label>
      {children}
      {error ? <FieldErrorText message={error} /> : hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function FieldErrorText({ message }: { message?: string }) {
  if (!message) return null;
  return <p className={cn("text-xs font-medium text-destructive")}>{message}</p>;
}
