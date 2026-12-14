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

type DeviceInfo = {
  userAgent?: string;
  maxTouchPoints?: number;
  /** True when the main pointer is a finger, as on a tablet showing the "desktop site". */
  coarsePointer?: boolean;
};

const readDevice = (): DeviceInfo => {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  const win = typeof window !== "undefined" ? window : undefined;
  return {
    userAgent: nav?.userAgent,
    maxTouchPoints: nav?.maxTouchPoints,
    coarsePointer: Boolean(win?.matchMedia?.("(pointer: coarse)")?.matches),
  };
};

/**
 * Phones and tablets, including tablets whose browser reports a desktop
 * user agent ("desktop site"), which are recognised by their touch-first pointer.
 */
export const isWhatsAppMobileDevice = (device: DeviceInfo = readDevice()): boolean => {
  if (/Android|iPhone|iPad|iPod/i.test(device.userAgent || "")) return true;
  return (device.maxTouchPoints || 0) > 0 && Boolean(device.coarsePointer);
};

/**
 * Phones and tablets get the wa.me app link, which the installed WhatsApp or
 * WhatsApp Business app claims and which shows WhatsApp's own page when no app
 * is installed. Computers keep the api.whatsapp.com direct-chat address.
 */
export const buildWhatsAppChatUrl = (
  phone: string,
  message?: string,
  mobile: boolean = isWhatsAppMobileDevice(),
): string => {
  const digits = getWhatsAppDigits(phone);
  const text = String(message || "").trim();
  if (mobile) {
    const base = `https://wa.me/${digits}`;
    return text ? `${base}?text=${encodeURIComponent(text)}` : base;
  }
  const base = `https://api.whatsapp.com/send?phone=${digits}`;
  return text ? `${base}&text=${encodeURIComponent(text)}` : base;
};

export const buildWhatsAppGreetingUrl = (phone: string, name: string, mobile?: boolean): string =>
  buildWhatsAppChatUrl(phone, `Hello ${String(name || "").trim()}`, mobile);

type ClickLikeEvent = { preventDefault?: () => void; stopPropagation?: () => void };

/**
 * The one action behind every lead WhatsApp control: opens the direct chat for
 * the saved number. On a computer it opens the chat in a new tab. On a phone or
 * tablet it lets the tapped link itself navigate, because the browser hands a
 * real link tap to the WhatsApp app, while a scripted popup can be blocked or
 * left as an empty tab.
 */
export const openDirectWhatsApp = (
  event: ClickLikeEvent | null | undefined,
  rawPhone: string,
  message = "",
  mobile: boolean = isWhatsAppMobileDevice(),
): boolean => {
  event?.stopPropagation?.();
  if (!isValidWhatsAppPhone(rawPhone)) {
    event?.preventDefault?.();
    window.alert("Please verify the saved mobile number.");
    return false;
  }
  if (mobile) return true;
  event?.preventDefault?.();
  window.open(buildWhatsAppChatUrl(rawPhone, message, false), "_blank", "noopener,noreferrer");
  return true;
};

/**
 * Props for the <a> every lead-row WhatsApp control renders: the href is the
 * same direct-chat address, and the click runs openDirectWhatsApp.
 */
export const getWhatsAppLinkProps = (
  phone: string,
  message?: string,
  mobile: boolean = isWhatsAppMobileDevice(),
) => ({
  href: buildWhatsAppChatUrl(phone, message, mobile),
  target: "_blank",
  rel: "noopener noreferrer",
  onClick: (event: ClickLikeEvent) => {
    openDirectWhatsApp(event, phone, message, mobile);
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
