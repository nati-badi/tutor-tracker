import { describe, expect, it } from 'vitest';
import {
  getCallUrl,
  getTelegramUrl,
  getWhatsAppUrl,
  toInternationalPhone,
  toWhatsAppPhone,
} from './phone';

describe('Ethiopian phone formatting', () => {
  it('formats Ethio Telecom (09...) numbers in all accepted input styles', () => {
    expect(toInternationalPhone('0900123456')).toBe('+251900123456');
    expect(toInternationalPhone('+251900123456')).toBe('+251900123456');
    expect(toInternationalPhone('251900123456')).toBe('+251900123456');
    expect(toInternationalPhone('0900 123 456')).toBe('+251900123456');
    expect(toInternationalPhone('+251 900-123-456')).toBe('+251900123456');
    expect(toInternationalPhone('251-900-123-456')).toBe('+251900123456');

    expect(toWhatsAppPhone('0900123456')).toBe('251900123456');
    expect(toWhatsAppPhone('+251 900 123 456')).toBe('251900123456');
  });

  it('formats Safaricom (07...) numbers in all accepted input styles', () => {
    expect(toInternationalPhone('0700123456')).toBe('+251700123456');
    expect(toInternationalPhone('+251700123456')).toBe('+251700123456');
    expect(toInternationalPhone('251700123456')).toBe('+251700123456');
    expect(toInternationalPhone('0700-123-456')).toBe('+251700123456');
    expect(toInternationalPhone('+251 700 123 456')).toBe('+251700123456');

    expect(toWhatsAppPhone('0700123456')).toBe('251700123456');
    expect(toWhatsAppPhone('+251-700-123-456')).toBe('251700123456');
  });

  it('returns null for empty or invalid numbers', () => {
    expect(toInternationalPhone('')).toBeNull();
    expect(toInternationalPhone('12345')).toBeNull();
    expect(toInternationalPhone('0800123456')).toBeNull();
    expect(toWhatsAppPhone('not-a-phone')).toBeNull();
  });

  it('builds Call, WhatsApp, and Telegram URLs', () => {
    expect(getCallUrl('0900123456')).toBe('tel:+251900123456');
    expect(getWhatsAppUrl('0700123456')).toBe('https://wa.me/251700123456');
    expect(getWhatsAppUrl('0900123456', 'ሰላም')).toBe(
      'https://wa.me/251900123456?text=%E1%88%B0%E1%88%8B%E1%88%9D',
    );
    expect(getTelegramUrl('0900123456')).toBe('https://t.me/+251900123456');
    expect(getTelegramUrl('0900123456', '@demo_parent', 'ሰላም')).toBe(
      'https://t.me/demo_parent?text=%E1%88%B0%E1%88%8B%E1%88%9D',
    );
  });
});
