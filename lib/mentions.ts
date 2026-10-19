// =====================================================================
//  lib/mentions.ts
//  @mentions in comments (shared by the browser and the server).
//
//  A mention is simply "@" + the person's display name inside the
//  comment text, e.g. "Can you check the prices, @Sara Khan?".
//  The picker inserts that text for you; typing it by hand works too.
//
//  The SERVER decides who was mentioned (findMentions) and saves their
//  ids in comments.mentions — a database trigger then puts a
//  notification in each person's bell.
// =====================================================================

export type MentionPerson = { id: string; full_name: string; email: string };

// The name used after "@": full name, or the email if no name is set
export function mentionName(p: Pick<MentionPerson, "full_name" | "email">): string {
  return p.full_name.trim() || p.email;
}

// Make a name safe to use inside a regular expression
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// "@Sara Khan" must not be followed by another letter or digit, so
// "@Sara" never matches inside "@Sarah Lee"
const mentionPattern = (name: string) => new RegExp(`@${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, "u");

// Ids of everyone mentioned in the text
export function findMentions(body: string, people: MentionPerson[]): string[] {
  return people.filter((p) => mentionPattern(mentionName(p)).test(body)).map((p) => p.id);
}

// Split text into plain parts and mention parts, so mentions can be
// highlighted. `names` = display names of the people mentioned.
export function splitMentions(body: string, names: string[]): { text: string; mention: boolean }[] {
  const unique = [...new Set(names.filter(Boolean))].sort((a, b) => b.length - a.length); // longest first
  if (unique.length === 0) return [{ text: body, mention: false }];

  // split() with ONE capture group returns [text, mention, text, mention, ...]
  // so every odd position is a mention
  const pattern = new RegExp(`(@(?:${unique.map(escapeRegExp).join("|")})(?![\\p{L}\\p{N}]))`, "u");
  return body
    .split(pattern)
    .map((text, i) => ({ text, mention: i % 2 === 1 }))
    .filter((part) => part.text !== "");
}

// While typing: is the cursor right after "@something"?
// Returns where the "@" starts and what was typed after it.
export function activeMentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const match = before.match(/(?:^|\s)@([^\s@]{0,30})$/u);
  if (!match) return null;
  return { start: caret - match[1].length - 1, query: match[1] };
}

// People whose name (any word) or email starts with what was typed
export function matchPeople(query: string, people: MentionPerson[], limit = 6): MentionPerson[] {
  const q = query.toLowerCase();
  return people
    .filter((p) => {
      if (!q) return true;
      const words = mentionName(p).toLowerCase().split(/\s+/);
      return words.some((w) => w.startsWith(q)) || p.email.toLowerCase().startsWith(q);
    })
    .slice(0, limit);
}
