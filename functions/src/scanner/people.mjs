import { createHash } from "node:crypto";

const NOREPLY = /^(?:\d+\+)?([a-z0-9-]+(?:\[bot\])?)@users\.noreply\.github\.com$/i;

const isBot = (name, email) => /\[bot\]|\bbot\b/i.test(name) || /\[bot\]|^bot@/i.test(email);

/**
 * Commits and reviews per person. A person is their GitHub login when it is known and a hash of
 * their email otherwise: the email itself is never stored.
 */
export function collectPeople({ commits, reviews = [] }) {
  const people = new Map();
  const person = (login, email, name) => {
    const handle = (login ?? NOREPLY.exec(email ?? "")?.[1])?.toLowerCase();
    const key = handle
      ? `github:${handle}`
      : `email:${createHash("sha256").update((email ?? name).trim().toLowerCase()).digest("hex")}`;
    let entry = people.get(key);
    if (!entry) {
      entry = { key, name: name?.trim() || handle || "Unknown author", bot: false, commits: 0, reviews: 0, lines: 0, first: null, last: null };
      people.set(key, entry);
    }
    entry.bot ||= isBot(name ?? handle ?? "", email ?? "");
    return entry;
  };
  const seen = (entry, date) => {
    const at = new Date(date).toISOString();
    if (!entry.first || at < entry.first) entry.first = at;
    if (!entry.last || at > entry.last) entry.last = at;
  };

  // Newest first, so the name shown is the one the person uses now.
  for (const commit of commits) {
    const entry = person(commit.login, commit.email, commit.name);
    entry.commits += 1;
    entry.lines += (commit.additions ?? 0) + (commit.deletions ?? 0);
    seen(entry, commit.date);
  }
  for (const review of reviews) {
    const entry = person(review.login, null, review.login);
    entry.reviews += 1;
    seen(entry, review.date);
  }
  return [...people.values()];
}
