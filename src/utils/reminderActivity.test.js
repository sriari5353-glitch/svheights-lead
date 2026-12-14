import { describe, expect, it } from "bun:test";
import {
  buildReminderActivityFeed,
  diffLeadActivity,
  getOriginalSchedule,
  getReschedules,
  isRescheduled,
  recordReminderChange,
} from "./reminderActivity";

const base = {
  id: "r1",
  leadId: "l1",
  datetime: "2026-12-14T08:30:00.000Z",
  message: "Call back",
  notified: false,
  createdAt: "2026-12-14T06:15:00.000Z",
  history: [],
};

describe("reminder rescheduling history", () => {
  it("keeps the original schedule and every earlier reschedule", () => {
    const first = { ...base, datetime: "2026-12-14T08:56:00.000Z" };
    first.history = recordReminderChange(base, first, "2026-12-14T07:00:00.000Z");
    const second = { ...first, datetime: "2026-12-15T04:30:00.000Z" };
    second.history = recordReminderChange(first, second, "2026-12-14T09:00:00.000Z");

    expect(isRescheduled(base)).toBe(false);
    expect(isRescheduled(second)).toBe(true);
    expect(getOriginalSchedule(second)).toBe("2026-12-14T08:30:00.000Z");
    expect(getReschedules(second).map((e) => [e.from, e.to])).toEqual([
      ["2026-12-14T08:30:00.000Z", "2026-12-14T08:56:00.000Z"],
      ["2026-12-14T08:56:00.000Z", "2026-12-15T04:30:00.000Z"],
    ]);
    expect(second.createdAt).toBe(base.createdAt);
  });

  it("records completion with its time and does not mark it as rescheduled", () => {
    const done = { ...base, notified: true };
    done.history = recordReminderChange(base, done, "2026-12-14T10:00:00.000Z");
    expect(done.history).toEqual([{ type: "completed", at: "2026-12-14T10:00:00.000Z" }]);
    expect(isRescheduled(done)).toBe(false);
  });

  it("adds nothing when nothing changed", () => {
    expect(recordReminderChange(base, { ...base })).toEqual([]);
  });
});

const lead = {
  id: "l1", name: "Rakesh", phone: "+919951503988", source: "Referral", sourceDetails: "",
  status: "New Lead", notes: "", feedback: "", rating: 1, leadDate: "2026-12-01",
  createdAt: "2026-12-01T05:00:00.000Z", updatedAt: "2026-12-01T05:00:00.000Z", activity: [],
};

describe("contact activity", () => {
  it("logs category and feedback changes with previous and updated values", () => {
    const entries = diffLeadActivity(lead, { ...lead, rating: 5, feedback: "Visited" }, "2026-12-14T07:00:00.000Z");
    expect(entries).toEqual([
      { at: "2026-12-14T07:00:00.000Z", label: "Category changed", from: "Cold", to: "Hot" },
      { at: "2026-12-14T07:00:00.000Z", label: "Feedback updated", from: "—", to: "Visited" },
    ]);
  });

  it("treats a note put in front as an addition, and any other notes change as an edit", () => {
    const withNote = { ...lead, notes: "14/12/2026, 11:45:00 AM: first" };
    expect(diffLeadActivity(lead, withNote)).toEqual([]);
    expect(diffLeadActivity(withNote, { ...withNote, notes: `14/12/2026, 12:00:00 PM: second\n\n${withNote.notes}` })).toEqual([]);
    expect(diffLeadActivity(withNote, { ...withNote, notes: "14/12/2026, 11:45:00 AM: changed" }).map((e) => e.label)).toEqual(["Notes edited"]);
  });
});

describe("activity feed", () => {
  it("lists everything newest first, including after completion", () => {
    const moved = { ...base, datetime: "2026-12-14T08:56:00.000Z" };
    moved.history = recordReminderChange(base, moved, "2026-12-14T07:00:00.000Z");
    const done = { ...moved, notified: true };
    done.history = recordReminderChange(moved, done, "2026-12-14T10:00:00.000Z");
    const changed = { ...lead, activity: diffLeadActivity(lead, { ...lead, rating: 3 }, "2026-12-14T08:00:00.000Z") };

    const feed = buildReminderActivityFeed(done, changed, [
      { timestamp: "14/12/2026, 9:00:00 AM", content: "Spoke to him", date: new Date("2026-12-14T09:00:00.000Z") },
      { timestamp: "", content: "old note", date: new Date(0) },
    ]);
    expect(feed.map((i) => i.label)).toEqual([
      "Reminder completed", "Note added", "Category changed", "Reminder rescheduled", "Reminder created", "Contact saved", "Note",
    ]);
    expect(feed[4].note).toBe("Call back");
    expect(feed[6].at).toBeNull();
  });
});
