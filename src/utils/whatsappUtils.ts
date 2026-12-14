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
 * WhatsApp deep link for one contact: opens wa.me with the number (digits only,
 * no +, spaces or dashes) and a "Hello <name>" greeting already typed in.
 * The name is URL encoded so spaces and symbols survive.
 */
export const buildWhatsAppChatUrl = (phone: string): string => {
  const raw = String(phone || "").trim();
  let digits = raw.replace(/[^0-9]/g, "");
  // Explicit international numbers keep their country code, including abroad leads.
  if (raw.startsWith("00")) digits = digits.slice(2);
  else if (!raw.startsWith("+")) {
    if (/^0[6-9]\d{9}$/.test(digits)) digits = digits.slice(1);
    if (/^[6-9]\d{9}$/.test(digits)) digits = `91${digits}`;
  }
  return `https://wa.me/${digits}`;
};

export const buildWhatsAppGreetingUrl = (phone: string, name: string): string => {
  const greeting = `Hello ${String(name || "").trim()}`.trim();
  return `${buildWhatsAppChatUrl(phone)}?text=${encodeURIComponent(greeting)}`;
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
