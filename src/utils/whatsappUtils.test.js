import { describe, expect, it } from "bun:test";
import {
  buildWhatsAppChatUrl,
  buildWhatsAppGreetingUrl,
  openWhatsAppDirectChat,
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
  it("adds 91 to a domestic number for a direct chat without a message", () => {
    expect(buildWhatsAppChatUrl("99515-03729")).toBe("https://api.whatsapp.com/send?phone=919951503729");
  });
  it("strips symbols without duplicating the Indian country code", () => {
    expect(buildWhatsAppChatUrl("+91 (99515) 03729")).toBe("https://api.whatsapp.com/send?phone=919951503729");
  });
  it("removes a domestic trunk prefix before adding 91", () => {
    expect(buildWhatsAppChatUrl("09951503729")).toBe("https://api.whatsapp.com/send?phone=919951503729");
  });
  it("keeps an explicit abroad country code", () => {
    expect(buildWhatsAppChatUrl("+44 7700 900123")).toBe("https://api.whatsapp.com/send?phone=447700900123");
  });
  it("converts an international dialing prefix to a direct-chat number", () => {
    expect(buildWhatsAppChatUrl("0044 7700 900123")).toBe("https://api.whatsapp.com/send?phone=447700900123");
  });
  it("uses the same Indian normalization and encodes greeting symbols", () => {
    expect(buildWhatsAppGreetingUrl("9951503729", "Ravi & Priya")).toBe(
      "https://api.whatsapp.com/send?phone=919951503729&text=Hello%20Ravi%20%26%20Priya",
    );
  });
  it("keeps digits only in the number and URL-encodes the name", () => {
    expect(buildWhatsAppGreetingUrl("+91 98765-43210", "Priya Sharma")).toBe(
      "https://api.whatsapp.com/send?phone=919876543210&text=Hello%20Priya%20Sharma",
    );
  });
  it("drops symbols from a pasted international number", () => {
    expect(buildWhatsAppGreetingUrl("+1 (415) 555-0132", "Ravi")).toBe(
      "https://api.whatsapp.com/send?phone=14155550132&text=Hello%20Ravi",
    );
  });
  it("opens the direct chat in a new tab and stops the row click", () => {
    const calls = [];
    const stopped = [];
    globalThis.window = { open: (...args) => calls.push(args) };
    const event = { preventDefault: () => stopped.push("default"), stopPropagation: () => stopped.push("propagation") };
    openWhatsAppDirectChat(event, "+91 99515-03729");
    openWhatsAppDirectChat(event, "(99515) 03729", "Hello Ravi");
    expect(calls).toEqual([
      ["https://api.whatsapp.com/send?phone=919951503729", "_blank", "noopener,noreferrer"],
      ["https://api.whatsapp.com/send?phone=919951503729&text=Hello%20Ravi", "_blank", "noopener,noreferrer"],
    ]);
    expect(stopped).toEqual(["default", "propagation", "default", "propagation"]);
  });
});
