// =====================================================================
//  components/comments/mention-textarea.tsx
//  A text box that suggests people while you type "@".
//
//    Type "@sa"            → a list shows Sara Khan, Sarah Lee, ...
//    ↑ / ↓ then Enter/Tab  → inserts "@Sara Khan "
//    Click a name          → same
//    Esc                   → closes the list
//    Ctrl+Enter (⌘+Enter)  → posts the comment (onSubmit)
//
//  The list sits under the box (not at the cursor), which works the
//  same on phones and desktops.
// =====================================================================
"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "cn";
import { Textarea } from "@/components/ui/textarea";
import { PersonAvatar } from "@/components/comments/person-avatar";
import { activeMentionQuery, matchPeople, mentionName, type MentionPerson } from "@/lib/mentions";

type Props = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  people: MentionPerson[]; // who can be mentioned (you are left out)
  label: string;           // read out by screen readers
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  onSubmit?: () => void;   // Ctrl/⌘ + Enter
};

export function MentionTextarea({ id, value, onChange, people, label, placeholder, autoFocus, disabled, onSubmit }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  // Where the "@" being typed starts, and the letters after it
  const [query, setQuery] = useState<{ start: number; query: string } | null>(null);
  const [active, setActive] = useState(0); // highlighted suggestion

  const suggestions = query ? matchPeople(query.query, people) : [];
  const open = suggestions.length > 0;

  // When the box opens (reply / edit), put the cursor at the END, after
  // any text already in it ("@Sara Khan " or the comment being edited).
  // Browsers would otherwise start at the beginning.
  useEffect(() => {
    const el = ref.current;
    if (!autoFocus || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [autoFocus]);

  // Re-check for "@..." whenever the text or the cursor changes
  function track(el: HTMLTextAreaElement) {
    const next = activeMentionQuery(el.value, el.selectionStart);
    // New letters typed → start again at the top of the list
    if (next?.start !== query?.start || next?.query !== query?.query) setActive(0);
    setQuery(next);
  }

  // Replace "@sa" with "@Sara Khan " and put the cursor after it
  function pick(person: MentionPerson) {
    const el = ref.current;
    if (!el || !query) return;
    const insert = `@${mentionName(person)} `;
    const next = value.slice(0, query.start) + insert + value.slice(el.selectionStart);
    onChange(next);
    setQuery(null);
    const caret = query.start + insert.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (open) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive((i) => (i + 1) % suggestions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive((i) => (i - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pick(suggestions[Math.min(active, suggestions.length - 1)]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setQuery(null);
        return;
      }
    }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      onSubmit?.();
    }
  }

  return (
    <div className="relative">
      <Textarea
        ref={ref}
        id={id}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          track(e.target);
        }}
        onSelect={(e) => track(e.currentTarget)}  // cursor moved
        onBlur={() => setQuery(null)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={5000}
        rows={3}
        // Screen readers: a text box with a suggestion list
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        className="min-h-20 resize-y"
      />

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="People"
          className="absolute top-full left-0 z-20 mt-1 w-72 max-w-full overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {suggestions.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown + preventDefault keeps the focus in the text box
              onMouseDown={(e) => {
                e.preventDefault();
                pick(p);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm",
                i === active && "bg-muted"
              )}
            >
              <PersonAvatar person={p} size="sm" />
              <span className="min-w-0 truncate font-medium">{mentionName(p)}</span>
              {p.full_name.trim() && <span className="ml-auto truncate text-xs text-muted-foreground">{p.email}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
