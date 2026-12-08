import { describe, expect, it } from "bun:test";
import {
  filterLeadsByWhatsAppCategories,
  getWhatsAppDelayBeforeMessage,
  personalizeWhatsAppMessage,
} from "./whatsappUtils";

describe("WhatsApp broadcast categories", () => {
  const leads = [
    { id: "cold", rating: 1 },
    { id: "warm-low", rating: 2 },
    { id: "warm-high", rating: 3 },
    { id: "hot-low", rating: 4 },
    { id: "hot-high", rating: 5 },
    { id: "uncategorized", rating: 0 },
  ];

  it("selects only leads in the checked categories", () => {
    expect(filterLeadsByWhatsAppCategories(leads, ["Warm", "Hot"]).map((lead) => lead.id)).toEqual([
      "warm-low",
      "warm-high",
      "hot-low",
      "hot-high",
    ]);
  });

  it("can explicitly include uncategorized leads", () => {
    expect(filterLeadsByWhatsAppCategories(leads, ["Uncategorized"]).map((lead) => lead.id)).toEqual([
      "uncategorized",
    ]);
  });
});

describe("WhatsApp message personalization", () => {
  it("replaces every name placeholder for the current lead", () => {
    expect(personalizeWhatsAppMessage("Hello {name}! Welcome, {NAME}.", "Priya")).toBe(
      "Hello Priya! Welcome, Priya.",
    );
  });
});

describe("WhatsApp safe-delivery spacing", () => {
  it("opens the first chat immediately", () => {
    expect(getWhatsAppDelayBeforeMessage(0)).toBe(0);
  });

  it("uses a 5 second minimum gap", () => {
    expect(getWhatsAppDelayBeforeMessage(1, () => 0)).toBe(5000);
  });

  it("uses a 20 second maximum gap", () => {
    expect(getWhatsAppDelayBeforeMessage(1, () => 0.999999)).toBe(20000);
  });
});
