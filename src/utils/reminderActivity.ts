import { format } from "date-fns";
import { ratingToCategory } from "./ratingUtils";
import type { Lead, Reminder } from "../types/crm";

/** One permanent entry in a reminder's history. Entries are only ever appended. */
export interface ReminderHistoryEntry {
  type: "rescheduled" | "message" | "completed" | "reopened";
  at: string; // ISO, when the change was made
  from?: string; // previous scheduled date and time (ISO)
  to?: string; // new scheduled date and time (ISO)
  messageFrom?: string;
  messageTo?: string;
}

/** One permanent entry in a contact's activity log. Entries are only ever appended. */
export interface LeadActivityEntry {
  at: string; // ISO
  label: string;
  from?: string;
  to?: string;
}

export interface ActivityFeedItem {
  key: string;
  label: string;
  at: Date | null;
  details: string[];
  note?: string;
}

const toDate = (iso?: string) => {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
};

/** "14 December 2026 – 2:00 PM" */
export const formatSchedule = (iso?: string) => {
  const d = toDate(iso);
  return d ? `${format(d, "d MMMM yyyy")} – ${format(d, "h:mm a")}` : "—";
};

/** The history after a reminder is saved: earlier entries are kept, new ones are added at the end. */
export function recordReminderChange(
  prev: Reminder,
  next: Reminder,
  now: string = new Date().toISOString(),
): ReminderHistoryEntry[] {
  const history = [...(prev.history || [])];
  const moved = new Date(prev.datetime).getTime() !== new Date(next.datetime).getTime();
  const messageChanged = (prev.message || "") !== (next.message || "");
  const messageChange = messageChanged ? { messageFrom: prev.message, messageTo: next.message } : {};

  if (moved) {
    history.push({ type: "rescheduled", at: now, from: prev.datetime, to: next.datetime, ...messageChange });
  } else if (messageChanged) {
    history.push({ type: "message", at: now, ...messageChange });
  }
  if (!prev.notified && next.notified) history.push({ type: "completed", at: now });
  if (prev.notified && !next.notified) history.push({ type: "reopened", at: now });
  return history;
}

export const getReschedules = (reminder: Reminder) =>
  (reminder.history || []).filter((entry) => entry.type === "rescheduled");

export const isRescheduled = (reminder: Reminder) => getReschedules(reminder).length > 0;

/** The date and time the reminder was first set for, whatever happened to it later. */
export const getOriginalSchedule = (reminder: Reminder) =>
  getReschedules(reminder)[0]?.from ?? reminder.datetime;

const getOriginalMessage = (reminder: Reminder) => {
  const first = (reminder.history || []).find((entry) => entry.messageFrom !== undefined);
  return first ? first.messageFrom : reminder.message;
};

const shown = (value?: string | null) => (value && String(value).trim() ? String(value) : "—");

/** New activity entries for a contact save, one per changed field, with previous and updated values. */
export function diffLeadActivity(prev: Lead, next: Lead, now: string = new Date().toISOString()): LeadActivityEntry[] {
  const entries: LeadActivityEntry[] = [];
  const compare = (label: string, before?: string | null, after?: string | null) => {
    if ((before || "") !== (after || "")) entries.push({ at: now, label, from: shown(before), to: shown(after) });
  };

  compare("Category changed", ratingToCategory(prev.rating) ?? "Uncategorized", ratingToCategory(next.rating) ?? "Uncategorized");
  compare("Feedback updated", prev.feedback, next.feedback);
  compare("Status changed", prev.status, next.status);
  compare("Contact name updated", prev.name, next.name);
  compare("Mobile number updated", prev.phone, next.phone);
  compare("Lead source updated", prev.source, next.source);
  compare("Additional details updated", prev.sourceDetails, next.sourceDetails);
  compare("Lead date updated", prev.leadDate, next.leadDate);

  // A new note is put in front of the saved ones and carries its own timestamp; anything else is an edit.
  const before = prev.notes || "";
  const after = next.notes || "";
  if (before !== after && !after.endsWith(before)) entries.push({ at: now, label: "Notes edited" });

  return entries;
}

/** Everything that happened to a reminder and its contact, newest first; undated items come last. */
export function buildReminderActivityFeed(
  reminder: Reminder | undefined,
  lead: Lead | undefined,
  notes: { timestamp: string; content: string; date: Date }[] = [],
): ActivityFeedItem[] {
  const items: ActivityFeedItem[] = [];
  const add = (item: Omit<ActivityFeedItem, "key">) => items.push({ ...item, key: String(items.length) });

  if (lead) {
    add({ label: "Contact saved", at: toDate(lead.createdAt), details: [] });
    (lead.activity || []).forEach((entry) =>
      add({
        label: entry.label,
        at: toDate(entry.at),
        details: entry.from !== undefined || entry.to !== undefined
          ? [`Previous: ${shown(entry.from)}`, `Updated: ${shown(entry.to)}`]
          : [],
      }),
    );
  }

  if (reminder) {
    add({
      label: "Reminder created",
      at: toDate(reminder.createdAt),
      details: [`Original schedule: ${formatSchedule(getOriginalSchedule(reminder))}`],
      note: getOriginalMessage(reminder) || undefined,
    });
    (reminder.history || []).forEach((entry) => {
      const at = toDate(entry.at);
      if (entry.type === "rescheduled") {
        add({
          label: "Reminder rescheduled",
          at,
          details: [`Previous: ${formatSchedule(entry.from)}`, `Updated: ${formatSchedule(entry.to)}`],
          note: entry.messageTo || undefined,
        });
      } else if (entry.type === "message") {
        add({
          label: "Reminder message updated",
          at,
          details: [`Previous: ${shown(entry.messageFrom)}`],
          note: entry.messageTo || undefined,
        });
      } else if (entry.type === "completed") {
        add({ label: "Reminder completed", at, details: [] });
      } else {
        add({ label: "Reminder reopened", at, details: [] });
      }
    });
  }

  notes.forEach((note) => {
    const dated = note.timestamp && note.date.getTime() > 0;
    add({ label: dated ? "Note added" : "Note", at: dated ? note.date : null, details: [], note: note.content });
  });

  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ta = a.item.at ? a.item.at.getTime() : -Infinity;
      const tb = b.item.at ? b.item.at.getTime() : -Infinity;
      return tb !== ta ? (tb > ta ? 1 : -1) : b.index - a.index;
    })
    .map(({ item }) => item);
}
