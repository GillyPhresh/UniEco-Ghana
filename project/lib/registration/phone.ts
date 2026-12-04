export function normalizeGhanaPhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.startsWith('233')) return `0${digits.slice(3)}`;
  if (digits.length === 9 && digits.startsWith('2')) return `0${digits}`;
  return digits;
}

export function isValidGhanaPhone(value: string): boolean {
  return /^0\d{9}$/.test(normalizeGhanaPhone(value));
}

/** Convert submitted contact numbers to international digits for wa.me and tel. */
export function followupPhoneDigits(value: string | null): string | null {
  const number = value?.trim().replace(/[ ()-]/g, '');
  if (!number) return null;
  if (/^0[1-9]\d{8}$/.test(number)) return '233' + number.slice(1);
  if (/^[235]\d{8}$/.test(number)) return '233' + number;
  const digits = number.replace(/^(?:\+|00)/, '');
  if (digits.startsWith('233')) return /^233[1-9]\d{8}$/.test(digits) ? digits : null;
  return /^(?:\+|00)/.test(number) && /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}
