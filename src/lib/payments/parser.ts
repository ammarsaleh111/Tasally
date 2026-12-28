import type { PaymentProvider } from "./constants";

const DEFAULT_ALLOWED_SENDERS = [
  "vf-cash",
  "vfcash",
  "vodafone cash",
  "vodafone",
  "instapay",
  "ipa",
  "ipn",
];

const ARABIC_INDIC_DIGITS: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  // Eastern Arabic / Persian variants
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

/**
 * Normalize Arabic-Indic digits and Arabic decimal/thousands separators to ASCII.
 */
export function normalizeDigits(input: string): string {
  return input
    .replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_INDIC_DIGITS[ch] ?? ch)
    .replace(/٫/g, ".");
}

/**
 * Returns the configured sender allowlist (lowercase), using PAYMENT_ALLOWED_SENDERS
 * if set, otherwise falling back to default Vodafone Cash & InstaPay sender tokens.
 */
export function getAllowedSenders(envValue = process.env.PAYMENT_ALLOWED_SENDERS): string[] {
  const raw = envValue?.trim();
  if (!raw) {
    return DEFAULT_ALLOWED_SENDERS;
  }
  const parsed = raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_ALLOWED_SENDERS;
}

/**
 * Checks whether the SMS/notification sender matches the allowlist.
 */
export function isAllowedSender(sender: string, envValue = process.env.PAYMENT_ALLOWED_SENDERS): boolean {
  const normalizedSender = normalizeDigits(sender).trim().toLowerCase();
  if (!normalizedSender) return false;
  const allowlist = getAllowedSenders(envValue);
  return allowlist.some(
    (allowed) => normalizedSender === allowed || normalizedSender.includes(allowed)
  );
}

/**
 * Infers payment provider from sender and message body.
 */
export function detectProvider(sender: string, rawMessage: string): PaymentProvider | null {
  const combined = `${normalizeDigits(sender)} ${normalizeDigits(rawMessage)}`.toLowerCase();
  if (
    combined.includes("instapay") ||
    combined.includes("انستاباي") ||
    combined.includes("انستا باي") ||
    /\b(ipa|ipn)\b/.test(combined)
  ) {
    return "INSTAPAY";
  }
  if (
    combined.includes("vf-cash") ||
    combined.includes("vfcash") ||
    combined.includes("vodafone") ||
    combined.includes("فودافون")
  ) {
    return "VF_CASH";
  }
  return null;
}

const AMOUNT_PATTERNS: RegExp[] = [
  // Arabic: "تم استلام مبلغ 32.07 جنيه" / "بمبلغ 32.07 ج.م" / "تحويل 32.07 جم"
  /(?:مبلغ|بمبلغ|استلام|تحويل|اضافة|إضافة)\s*[:\-]?\s*(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:جنيه|ج\.م|جم|egp|le)?/i,
  // English currency before number: "EGP 32.07" / "LE 32.07"
  /(?:egp|le)\s*(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)/i,
  // Number before currency: "32.07 EGP" / "32.07 LE" / "32.07 جنيه" / "32.07 ج.م" / "32.07 جم"
  /(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:egp|le|جنيه|ج\.م|جم)/i,
  // English verbs: "received 32.07" / "amount: 32.07"
  /(?:received|transfer\s+of|amount)\s*[:\-]?\s*(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)/i,
];

/**
 * Extracts a normalized 2-decimal EGP amount string (e.g. "32.07") from an SMS/notification.
 * Returns null if no valid positive amount can be extracted.
 */
export function extractAmount(rawMessage: string): string | null {
  const normalized = normalizeDigits(rawMessage);

  for (const pattern of AMOUNT_PATTERNS) {
    const match = normalized.match(pattern);
    if (!match?.[1]) continue;

    const cleaned = match[1].replace(/,/g, "");
    const value = Number.parseFloat(cleaned);
    if (Number.isFinite(value) && value > 0) {
      return value.toFixed(2);
    }
  }

  return null;
}

const TX_ID_PATTERNS: RegExp[] = [
  /(?:transaction\s*id|tx\s*id|ref(?:erence)?(?:\s*(?:no|id|number))?|operation\s*(?:no|id|number))\s*[:#\-]\s*([A-Za-z0-9_-]{4,64})/i,
  /(?:transaction\s*id|tx\s*id|ref(?:erence)?(?:\s*(?:no|id|number))?|operation\s*(?:no|id|number))\s+(?=[A-Za-z0-9_-]*\d)([A-Za-z0-9_-]{4,64})/i,
  /(?:رقم العملية|رقم المرجع|المرجع|مرجع|رقم المعاملة|رقم التحويل)\s*[:#\-]?\s*([A-Za-z0-9_-]{4,64})/i,
];

/**
 * Extracts an optional transaction/reference ID from the SMS/notification text.
 */
export function extractExternalTxId(rawMessage: string): string | null {
  const normalized = normalizeDigits(rawMessage);

  for (const pattern of TX_ID_PATTERNS) {
    const match = normalized.match(pattern);
    if (match?.[1]) {
      return match[1].trim();
    }
  }

  return null;
}

export interface ParsedPaymentMessage {
  allowedSender: boolean;
  provider: PaymentProvider | null;
  amount: string | null;
  externalTxId: string | null;
}

export function parsePaymentMessage(
  sender: string,
  rawMessage: string,
  explicitExternalTxId?: string | null
): ParsedPaymentMessage {
  const allowedSender = isAllowedSender(sender);
  const provider = detectProvider(sender, rawMessage);
  const amount = extractAmount(rawMessage);
  const cleanedExplicitTxId = explicitExternalTxId?.trim() || null;
  const externalTxId = cleanedExplicitTxId ?? extractExternalTxId(rawMessage);

  return {
    allowedSender,
    provider,
    amount,
    externalTxId,
  };
}
