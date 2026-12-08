import { ratingToCategory } from "@/utils/ratingUtils";
import type { LeadCategory } from "@/utils/ratingUtils";

export type WhatsAppBroadcastCategory = LeadCategory | "Uncategorized";

export const WHATSAPP_BROADCAST_CATEGORIES: WhatsAppBroadcastCategory[] = [
  "Cold",
  "Warm",
  "Hot",
  "Uncategorized",
];

export const getWhatsAppBroadcastCategory = (rating?: number): WhatsAppBroadcastCategory =>
  ratingToCategory(rating) ?? "Uncategorized";

export const filterLeadsByWhatsAppCategories = <T extends { rating?: number }>(
  leads: T[],
  selectedCategories: WhatsAppBroadcastCategory[],
): T[] => leads.filter((lead) => selectedCategories.includes(getWhatsAppBroadcastCategory(lead.rating)));

/** Replace every {name} placeholder, without changing the rest of the message. */
export const personalizeWhatsAppMessage = (message: string, leadName: string): string =>
  message.replace(/\{name\}/gi, leadName);

/**
 * The first chat opens immediately. Every later chat waits a random whole
 * number of seconds from 5 through 20 after the previous chat was opened.
 */
export const getWhatsAppDelayBeforeMessage = (
  messageIndex: number,
  random: () => number = Math.random,
): number => {
  if (messageIndex <= 0) return 0;
  const seconds = 5 + Math.floor(random() * 16);
  return seconds * 1000;
};
