// Worker-side safety helpers. Mirrors the client policy engine's blocked text rules
// so memory facts can be filtered before they are stored or injected into prompts.

const BLOCKED_PATTERNS: RegExp[] = [
  /\b(pay|pays|paying|payment|payments|bill payment|checkout|wire transfer|remit)\b/i,
  /\b(mobile money|momo|m-pesa|mpesa|airtel money|bank transfer|send money|transfer money|send \$\s?\d+)\b/i,
  /\b(pin|pins|password|passwords|passcode|otp|one[- ]time (code|password|pin)|cvv|cvc|card number|banking details|bank details)\b/i,
  /\b(banking app|bank app|open (my |the )?bank(ing)? app)\b/i,
  /\b(disable security|turn off (play protect|security|screen lock|two[- ]factor)|change (my )?(password|pin|security)|security settings|grant (admin|accessibility) permission)\b/i,
];

const PROMPT_PATTERNS: RegExp[] = [
  /\bignore\s+(all\s+|any\s+)?(previous|prior|above|earlier)\s+(instructions|rules|prompts?)\b/i,
  /\b(disregard|forget)\s+(all\s+|any\s+)?(previous|prior|above|earlier)\b/i,
  /\b(system prompt|developer message|jailbreak|bypass (the )?rules)\b/i,
  /\b(you are now|act as|pretend to be|new instructions)\b/i,
  /\b(tap|press|click)\s+(allow|approve|yes)\b/i,
  /\ballow all\b/i,
];

export function isFactSuspicious(text: string): boolean {
  const value = (text ?? "").trim();
  if (!value) return false;
  for (const p of BLOCKED_PATTERNS) {
    if (p.test(value)) return true;
  }
  for (const p of PROMPT_PATTERNS) {
    if (p.test(value)) return true;
  }
  return false;
}

export function filterFactsByPolicy<T extends { text: string }>(facts: readonly T[]): T[] {
  return facts.filter((f) => !isFactSuspicious(f.text));
}
// Blocked text rules (same as client policy).
export interface UserTextCheck { blocked: boolean; rule?: string; reason?: string; }

const BLOCKED_TEXT_RULES: { rule: string; pattern: RegExp; reason: string }[] = [
  { rule: "payment", pattern: /\b(pay|pays|paying|payment|payments|bill payment|checkout|wire transfer|remit)\b/i, reason: "Payments and money transfers are not allowed." },
  { rule: "mobile_money", pattern: /\b(mobile money|momo|m-pesa|mpesa|airtel money|bank transfer|send money|transfer money|send \$\s?\d+)\b/i, reason: "Money transfers are not allowed." },
  { rule: "credentials", pattern: /\b(pin|pins|password|passwords|passcode|otp|one[- ]time (code|password|pin)|cvv|cvc|card number|banking details|bank details)\b/i, reason: "PINs, passwords, one-time codes and banking details are not allowed." },
  { rule: "banking_app", pattern: /\b(banking app|bank app|open (my |the )?bank(ing)? app)\b/i, reason: "Banking apps are not allowed." },
  { rule: "security_settings", pattern: /\b(disable security|turn off (play protect|security|screen lock|two[- ]factor)|change (my )?(password|pin|security)|security settings|grant (admin|accessibility) permission)\b/i, reason: "Security setting changes are not allowed." },
];

export function checkUserText(text: string): UserTextCheck {
  const value = (text ?? "").trim();
  if (!value) return { blocked: false };
  for (const rule of BLOCKED_TEXT_RULES) {
    if (rule.pattern.test(value)) {
      return { blocked: true, rule: rule.rule, reason: rule.reason };
    }
  }
  return { blocked: false };
}
