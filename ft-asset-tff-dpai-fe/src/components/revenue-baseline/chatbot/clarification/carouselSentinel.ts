/**
 * Prefix that marks a message as a carousel Q&A summary display-only message.
 * ChatBotCarbon's customSendMessage intercepts this prefix and skips the
 * WebSocket send — the message is displayed right-aligned as a user bubble
 * (because Carbon's customSendMessage path always renders right-side) but
 * never forwarded to the backend.
 */
export const CAROUSEL_SUMMARY_PREFIX = "__CAROUSEL_SUMMARY__:";
