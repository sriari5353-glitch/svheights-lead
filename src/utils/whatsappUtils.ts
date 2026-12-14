import { ratingToCategory } from "@/utils/ratingUtils";

export type WhatsAppBroadcastCategory =
  | "Uncategorized" | "Prospects" | "Follow up" | "Visited" | "Cold" | "Warm" | "Hot";

export const WHATSAPP_BROADCAST_CATEGORIES: WhatsAppBroadcastCategory[] = [
  "Uncategorized", "Prospects", "Follow up", "Visited", "Cold", "Warm", "Hot",
];

const FEEDBACK_TO_CATEGORY: Record<string, WhatsAppBroadcastCategory> = {
  Prospect: "Prospects",
  "Follow-up": "Follow up",
  Visited: "Visited",
};

type CategorizableLead = { rating?: number; feedback?: string };

/** All categories a lead belongs to: its feedback stage and its Cold/Warm/Hot rating. Uncategorized means neither. */
export const getWhatsAppBroadcastCategories = (lead: CategorizableLead): WhatsAppBroadcastCategory[] => {
  const result: WhatsAppBroadcastCategory[] = [];
  const fb = lead.feedback ? FEEDBACK_TO_CATEGORY[lead.feedback] : undefined;
  if (fb) result.push(fb);
  const rating = ratingToCategory(lead.rating);
  if (rating) result.push(rating);
  if (result.length === 0) result.push("Uncategorized");
  return result;
};

export const filterLeadsByWhatsAppCategories = <T extends CategorizableLead>(
  leads: T[],
  selectedCategories: WhatsAppBroadcastCategory[],
): T[] =>
  leads.filter((lead) => getWhatsAppBroadcastCategories(lead).some((c) => selectedCategories.includes(c)));

/** Replace every {name} or [name] placeholder, without changing the rest of the message. */
export const personalizeWhatsAppMessage = (message: string, leadName: string): string =>
  message.replace(/\{name\}|\[name\]/gi, leadName);

/**
 * Digits-only WhatsApp number with a country code: symbols are removed and a
 * 10-digit Indian number gets 91. Explicit abroad country codes are kept.
 */
export const normalizeWhatsAppPhone = (phone: string): string => {
  const raw = String(phone || "").trim();
  let digits = raw.replace(/[^0-9]/g, "");
  if (raw.startsWith("00")) digits = digits.slice(2);
  else if (!raw.startsWith("+")) {
    if (/^0\d{10}$/.test(digits)) digits = digits.slice(1);
    if (/^\d{10}$/.test(digits)) digits = `91${digits}`;
  }
  return digits;
};

/**
 * Official click-to-chat link (https://wa.me/<digits>), which opens the chat with that
 * number directly; the text is added only when a message is given.
 */
export const buildWhatsAppChatUrl = (phone: string, message?: string): string => {
  const base = `https://wa.me/${normalizeWhatsAppPhone(phone)}`;
  const text = String(message || "").trim();
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
};

export const buildWhatsAppGreetingUrl = (phone: string, name: string): string =>
  buildWhatsAppChatUrl(phone, `Hello ${String(name || "").trim()}`);

type ClickLikeEvent = { stopPropagation: () => void };

/**
 * Props for the real <a> link every lead-row WhatsApp control renders. A real link
 * (not window.open) lets the phone or tablet hand the chat straight to the WhatsApp
 * app and is never stopped by a popup blocker. The click is kept from reaching the row.
 */
export const getWhatsAppLinkProps = (phone: string, message?: string) => ({
  href: buildWhatsAppChatUrl(phone, message),
  target: "_blank",
  rel: "noopener noreferrer",
  onClick: (event: ClickLikeEvent) => event.stopPropagation(),
});

/**
 * The first chat opens immediately. Every later chat waits a random whole
 * number of seconds from 2 through 5 after the previous chat was opened.
 */
export const getWhatsAppDelayBeforeMessage = (
  messageIndex: number,
  random: () => number = Math.random,
): number => {
  if (messageIndex <= 0) return 0;
  const seconds = 2 + Math.floor(random() * 4);
  return seconds * 1000;
};
