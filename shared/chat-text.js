// Plain Hebrew/English chat, digits and common punctuation. Emoji sequences,
// other scripts and invisible formatting controls are not accepted.
const allowedText = /^[\x20-\x7E\t\r\n\u0591-\u05C7\u05D0-\u05EA\u05EF-\u05F4\u2010-\u2015\u2018-\u201F\u2026\u20AA]+$/u;
export const chatTextError = 'אפשר לכתוב בצ׳אט בעברית ובאנגלית בלבד, ללא אימוג׳ים.';
export function isAllowedChatText(text) {
    return typeof text === 'string' && allowedText.test(text);
}
