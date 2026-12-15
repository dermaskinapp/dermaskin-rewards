// UK phone numbers as stored ("0161 850 5060") to link formats.

/** "0161 850 5060" -> "+441618505060" (for tel: links). */
export function telHref(number: string): string {
  const digits = number.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return `tel:${digits}`;
  if (digits.startsWith("44")) return `tel:+${digits}`;
  return `tel:+44${digits.replace(/^0/, "")}`;
}

/** "0161 850 5060" -> "https://wa.me/441618505060" (opens a WhatsApp chat). */
export function whatsappChatUrl(number: string): string {
  return `https://wa.me/${telHref(number).replace("tel:+", "")}`;
}
