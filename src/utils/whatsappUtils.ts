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
 * The saved number with only formatting removed. The country code is whatever
 * was saved on the lead: nothing is added, replaced or assumed.
 */
export const getWhatsAppDigits = (phone: string): string => String(phone || "").replace(/\D/g, "");

/** A full international number is 8 to 15 digits. */
export const isValidWhatsAppPhone = (phone: string): boolean => {
  const digits = getWhatsAppDigits(phone);
  return digits.length >= 8 && digits.length <= 15;
};

export const buildWhatsAppChatUrl = (phone: string, message?: string): string => {
  const base = `https://api.whatsapp.com/send?phone=${getWhatsAppDigits(phone)}`;
  const text = String(message || "").trim();
  return text ? `${base}&text=${encodeURIComponent(text)}` : base;
};

export const buildWhatsAppGreetingUrl = (phone: string, name: string): string =>
  buildWhatsAppChatUrl(phone, `Hello ${String(name || "").trim()}`);

type ClickLikeEvent = { preventDefault?: () => void; stopPropagation?: () => void };

/** The one action behind every lead WhatsApp control: opens the direct chat for the saved number. */
export const openDirectWhatsApp = (
  event: ClickLikeEvent | null | undefined,
  rawPhone: string,
  message = "",
): boolean => {
  event?.preventDefault?.();
  event?.stopPropagation?.();
  if (!isValidWhatsAppPhone(rawPhone)) {
    window.alert("Please verify the saved mobile number.");
    return false;
  }
  window.open(buildWhatsAppChatUrl(rawPhone, message), "_blank", "noopener,noreferrer");
  return true;
};

/**
 * Props for the <a> every lead-row WhatsApp control renders: the href is the
 * same direct-chat address, and the click runs openDirectWhatsApp.
 */
export const getWhatsAppLinkProps = (phone: string, message?: string) => ({
  href: buildWhatsAppChatUrl(phone, message),
  target: "_blank",
  rel: "noopener noreferrer",
  onClick: (event: ClickLikeEvent) => {
    openDirectWhatsApp(event, phone, message);
  },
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
