/**
 * Normalizes Ethiopian phone numbers (Ethio Telecom 09... and Safaricom 07...)
 * into +251... for calls/Telegram and 251... (without +) for WhatsApp.
 */

function stripFormatting(raw: string): string {
  return raw.trim().replace(/[\s\-()]/g, '');
}

/**
 * Converts an Ethiopian phone number to +2519XXXXXXXX or +2517XXXXXXXX.
 * Returns null if the input is not a valid Ethiopian mobile number.
 */
export function toInternationalPhone(raw: string): string | null {
  const cleaned = stripFormatting(raw);
  if (!cleaned) {
    return null;
  }

  let nationalNineDigits: string | null = null;

  if (/^0[79]\d{8}$/.test(cleaned)) {
    nationalNineDigits = cleaned.slice(1);
  } else if (/^\+251[79]\d{8}$/.test(cleaned)) {
    nationalNineDigits = cleaned.slice(4);
  } else if (/^251[79]\d{8}$/.test(cleaned)) {
    nationalNineDigits = cleaned.slice(3);
  }

  if (!nationalNineDigits) {
    return null;
  }

  return `+251${nationalNineDigits}`;
}

/**
 * Converts an Ethiopian phone number to 2519XXXXXXXX or 2517XXXXXXXX (no plus)
 * for WhatsApp wa.me links.
 */
export function toWhatsAppPhone(raw: string): string | null {
  const international = toInternationalPhone(raw);
  return international ? international.slice(1) : null;
}

export function getCallUrl(raw: string): string | null {
  const international = toInternationalPhone(raw);
  return international ? `tel:${international}` : null;
}

export function getWhatsAppUrl(raw: string, message?: string): string | null {
  const waPhone = toWhatsAppPhone(raw);
  if (!waPhone) {
    return null;
  }
  if (message) {
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/${waPhone}`;
}

export function getTelegramUrl(
  rawPhone: string,
  telegramUsername?: string,
  message?: string,
): string | null {
  const cleanUsername = telegramUsername?.trim().replace(/^@/, '');
  if (cleanUsername) {
    if (message) {
      return `https://t.me/${cleanUsername}?text=${encodeURIComponent(message)}`;
    }
    return `https://t.me/${cleanUsername}`;
  }

  const international = toInternationalPhone(rawPhone);
  return international ? `https://t.me/${international}` : null;
}
