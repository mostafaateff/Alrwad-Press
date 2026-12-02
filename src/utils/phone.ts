/** Egyptian local mobile (01xxxxxxxxx) → wa.me link with country code 20. */
export const whatsappLink = (phone: string, text?: string): string => {
  const digits = phone.replace(/\D/g, '');
  const international = digits.startsWith('0') ? `20${digits.slice(1)}` : digits;
  return `https://wa.me/${international}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};
