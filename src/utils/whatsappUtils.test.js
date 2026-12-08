import { describe, expect, it } from "bun:test";
import {
  buildWhatsAppGreetingUrl,
  filterLeadsByWhatsAppCategories,
  getWhatsAppDelayBeforeMessage,
  personalizeWhatsAppMessage,
} from "./whatsappUtils";

describe("WhatsApp broadcast categories", () => {
  const leads = [
    { id: "cold", rating: 1, feedback: "" },
    { id: "warm", rating: 3, feedback: "" },
    { id: "hot", rating: 5, feedback: "" },
    { id: "prospect", rating: 0, feedback: "Prospect" },
    { id: "followup-hot", rating: 4, feedback: "Follow-up" },
    { id: "visited", rating: 0, feedback: "Visited" },
    { id: "uncategorized", rating: 0, feedback: "" },
  ];
  const ids = (cats) => filterLeadsByWhatsAppCategories(leads, cats).map((l) => l.id);

  it("matches rating categories", () => {
    expect(ids(["Hot"])).toEqual(["hot", "followup-hot"]);
  });
  it("matches feedback categories", () => {
    expect(ids(["Prospects", "Visited"])).toEqual(["prospect", "visited"]);
    expect(ids(["Follow up"])).toEqual(["followup-hot"]);
  });
  it("uncategorized means no rating and no feedback stage", () => {
    expect(ids(["Uncategorized"])).toEqual(["uncategorized"]);
  });
  it("no categories selects no leads", () => {
    expect(ids([])).toEqual([]);
  });
});

describe("WhatsApp message personalization", () => {
  it("replaces {name} and [name] placeholders", () => {
    expect(personalizeWhatsAppMessage("Hello {name}! Welcome, [Name].", "Priya")).toBe(
      "Hello Priya! Welcome, Priya.",
    );
  });
});

describe("WhatsApp safe-delivery spacing", () => {
  it("opens the first chat immediately", () => {
    expect(getWhatsAppDelayBeforeMessage(0)).toBe(0);
  });
  it("uses a 2 second minimum gap", () => {
    expect(getWhatsAppDelayBeforeMessage(1, () => 0)).toBe(2000);
  });
  it("uses a 5 second maximum gap", () => {
    expect(getWhatsAppDelayBeforeMessage(1, () => 0.999999)).toBe(5000);
  });
});

describe("WhatsApp greeting link", () => {
  it("keeps digits only in the number and URL-encodes the name", () => {
    expect(buildWhatsAppGreetingUrl("+91 98765-43210", "Priya Sharma")).toBe(
      "https://wa.me/919876543210?text=Hello%20Priya%20Sharma",
    );
  });
  it("drops symbols from a pasted international number", () => {
    expect(buildWhatsAppGreetingUrl("+1 (415) 555-0132", "Ravi")).toBe(
      "https://wa.me/14155550132?text=Hello%20Ravi",
    );
  });
});
