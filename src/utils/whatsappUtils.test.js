import { describe, expect, it } from "bun:test";
import {
  buildWhatsAppChatUrl,
  buildWhatsAppGreetingUrl,
  getWhatsAppLinkProps,
  getWhatsAppDigits,
  isWhatsAppMobileDevice,
  isValidWhatsAppPhone,
  openDirectWhatsApp,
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

describe("WhatsApp direct chat uses the exact saved number", () => {
  it("keeps whichever country code was saved and removes only formatting", () => {
    expect(getWhatsAppDigits("+91 9876543210")).toBe("919876543210");
    expect(getWhatsAppDigits("+1 9876543210")).toBe("19876543210");
    expect(getWhatsAppDigits("+44 9876543210")).toBe("449876543210");
    expect(getWhatsAppDigits("+971 (98765) 432-10")).toBe("9719876543210");
  });
  it("never adds 91 to a number saved without a country code", () => {
    expect(getWhatsAppDigits("99515-03729")).toBe("9951503729");
    expect(buildWhatsAppChatUrl("9951503729")).toBe("https://api.whatsapp.com/send?phone=9951503729");
  });
  it("accepts 8 to 15 digits only", () => {
    expect(isValidWhatsAppPhone("1234567")).toBe(false);
    expect(isValidWhatsAppPhone("12345678")).toBe(true);
    expect(isValidWhatsAppPhone("123456789012345")).toBe(true);
    expect(isValidWhatsAppPhone("1234567890123456")).toBe(false);
    expect(isValidWhatsAppPhone("")).toBe(false);
  });
  it("adds the URL-encoded message for the chat button", () => {
    expect(buildWhatsAppGreetingUrl("+91 98765-43210", "Ravi & Priya")).toBe(
      "https://api.whatsapp.com/send?phone=919876543210&text=Hello%20Ravi%20%26%20Priya",
    );
  });
});

describe("shared WhatsApp click action", () => {
  const run = (phone, message) => {
    const calls = { opened: [], alerts: [], stopped: 0, prevented: 0 };
    globalThis.window = {
      open: (...args) => calls.opened.push(args),
      alert: (text) => calls.alerts.push(text),
    };
    const event = { preventDefault: () => calls.prevented++, stopPropagation: () => calls.stopped++ };
    return { calls, event, phone, message };
  };
  it("opens the direct chat in a new tab and blocks the row click", () => {
    const { calls, event } = run();
    expect(openDirectWhatsApp(event, "+44 7700 900123", "Hello Ravi")).toBe(true);
    expect(calls.opened).toEqual([
      ["https://api.whatsapp.com/send?phone=447700900123&text=Hello%20Ravi", "_blank", "noopener,noreferrer"],
    ]);
    expect(calls.prevented).toBe(1);
    expect(calls.stopped).toBe(1);
  });
  it("asks to verify a number that is too short instead of opening WhatsApp", () => {
    const { calls, event } = run();
    expect(openDirectWhatsApp(event, "12345")).toBe(false);
    expect(calls.opened).toEqual([]);
    expect(calls.alerts).toEqual(["Please verify the saved mobile number."]);
  });
  it("lead name and chat button run the same action on the same number", () => {
    const { calls, event } = run();
    const name = getWhatsAppLinkProps("+91 99515-03729");
    const chat = getWhatsAppLinkProps("+91 99515-03729", "Hello Ravi");
    expect(name.href).toBe("https://api.whatsapp.com/send?phone=919951503729");
    expect(chat.href).toBe("https://api.whatsapp.com/send?phone=919951503729&text=Hello%20Ravi");
    name.onClick(event);
    chat.onClick(event);
    expect(calls.opened.map((c) => c[0])).toEqual([name.href, chat.href]);
    expect(calls.stopped).toBe(2);
  });
});

describe("WhatsApp on Android phones and tablets", () => {
  const ANDROID_PHONE = "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";
  const ANDROID_TABLET = "Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 Chrome/126.0 Safari/537.36";
  const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36";
  const TABLET_DESKTOP_SITE = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36";

  it("recognises Android phones and tablets, and tablets showing the desktop site", () => {
    expect(isWhatsAppMobileDevice({ userAgent: ANDROID_PHONE })).toBe(true);
    expect(isWhatsAppMobileDevice({ userAgent: ANDROID_TABLET })).toBe(true);
    expect(isWhatsAppMobileDevice({ userAgent: TABLET_DESKTOP_SITE, maxTouchPoints: 5, coarsePointer: true })).toBe(true);
  });
  it("keeps computers, touch-screen laptops included, on the computer path", () => {
    expect(isWhatsAppMobileDevice({ userAgent: DESKTOP })).toBe(false);
    expect(isWhatsAppMobileDevice({ userAgent: DESKTOP, maxTouchPoints: 10, coarsePointer: false })).toBe(false);
  });
  it("uses wa.me with the exact saved number, and ?text= when there is a message", () => {
    expect(buildWhatsAppChatUrl("+44 7700 900123", "", true)).toBe("https://wa.me/447700900123");
    expect(buildWhatsAppChatUrl("9951503729", "", true)).toBe("https://wa.me/9951503729");
    expect(buildWhatsAppChatUrl("+91 99515-03729", "Hello Ravi & Priya", true)).toBe(
      "https://wa.me/919951503729?text=Hello%20Ravi%20%26%20Priya",
    );
  });
  it("keeps the computer address unchanged", () => {
    expect(buildWhatsAppChatUrl("+91 99515-03729", "Hello Ravi", false)).toBe(
      "https://api.whatsapp.com/send?phone=919951503729&text=Hello%20Ravi",
    );
  });
  it("lets the tapped link open WhatsApp itself: no popup, row click blocked", () => {
    const calls = { opened: [], alerts: [], stopped: 0, prevented: 0 };
    globalThis.window = { open: (...a) => calls.opened.push(a), alert: (t) => calls.alerts.push(t) };
    const event = { preventDefault: () => calls.prevented++, stopPropagation: () => calls.stopped++ };
    const name = getWhatsAppLinkProps("+91 99515-03729", undefined, true);
    const chat = getWhatsAppLinkProps("+91 99515-03729", "Hello Ravi", true);
    expect(name.href).toBe("https://wa.me/919951503729");
    expect(chat.href).toBe("https://wa.me/919951503729?text=Hello%20Ravi");
    name.onClick(event);
    chat.onClick(event);
    expect(calls.opened).toEqual([]);
    expect(calls.prevented).toBe(0);
    expect(calls.stopped).toBe(2);
  });
  it("stops the tap and asks to verify a number that is too short", () => {
    const calls = { opened: [], alerts: [], stopped: 0, prevented: 0 };
    globalThis.window = { open: (...a) => calls.opened.push(a), alert: (t) => calls.alerts.push(t) };
    const event = { preventDefault: () => calls.prevented++, stopPropagation: () => calls.stopped++ };
    getWhatsAppLinkProps("12345", undefined, true).onClick(event);
    expect(calls.prevented).toBe(1);
    expect(calls.alerts).toEqual(["Please verify the saved mobile number."]);
  });
});
