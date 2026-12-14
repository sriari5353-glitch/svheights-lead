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

/** Direct-chat link (never a share/contact-picker link); the text is added only when a message is given. */
export const buildWhatsAppChatUrl = (phone: string, message?: string): string => {
  const base = `https://api.whatsapp.com/send?phone=${normalizeWhatsAppPhone(phone)}`;
  const text = String(message || "").trim();
  return text ? `${base}&text=${encodeURIComponent(text)}` : base;
};

export const buildWhatsAppGreetingUrl = (phone: string, name: string): string =>
  buildWhatsAppChatUrl(phone, `Hello ${String(name || "").trim()}`);

type ClickLikeEvent = { preventDefault: () => void; stopPropagation: () => void };

/** The one handler every lead-row WhatsApp control uses: stops the row click and opens the direct chat in a new tab. */
export const openWhatsAppDirectChat = (event: ClickLikeEvent | undefined, phone: string, message?: string): void => {
  event?.preventDefault();
  event?.stopPropagation();
  window.open(buildWhatsAppChatUrl(phone, message), "_blank", "noopener,noreferrer");
};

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
