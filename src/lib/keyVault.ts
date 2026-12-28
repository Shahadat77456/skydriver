import * as db from "./db";

// Device-only IndexedDB kv store key for the whole vault.
export const VAULT_KV = "keyVault";

export type KeyProvider = "gemini" | "openrouter" | "groq" | "qwen";

export type KeyStatus = "ok" | "limited" | "invalid";

export type VaultKey = {
  id: string;
  provider: KeyProvider;
  label: string;
  key: string;
  model: string;
  status: KeyStatus;
  day: string; // UTC date YYYY-MM-DD
  usedToday: number;
  lastError?: string;
};

export const MAX_KEYS = 10;

export const PROVIDERS: {
  id: KeyProvider;
  name: string;
  keyUrl: string;
  defaultModel: string;
  placeholder: string;
  pattern: RegExp;
}[] = [
  {
    id: "gemini",
    name: "Google Gemini",
    keyUrl: "https://aistudio.google.com/apikey",
    defaultModel: "",
    placeholder: "Paste your Gemini key",
    pattern: /^[A-Za-z0-9_-]{20,128}$/,
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    keyUrl: "https://openrouter.ai/keys",
    defaultModel: "openrouter/free",
    placeholder: "sk-or-v1-...",
    pattern: /^[A-Za-z0-9_-]{20,256}$/,
  },
  {
    id: "groq",
    name: "Groq",
    keyUrl: "https://console.groq.com/keys",
    defaultModel: "openai/gpt-oss-20b",
    placeholder: "gsk_...",
    pattern: /^[A-Za-z0-9_-]{20,256}$/,
  },
  {
    id: "qwen",
    name: "Alibaba Qwen (backup)",
    keyUrl: "https://modelstudio.console.alibabacloud.com/ap-southeast-1?apiKey=1#/api-key",
    defaultModel: "qwen4-35b-a3b",
    placeholder: "sk-...",
    pattern: /^[A-Za-z0-9_-]{20,256}$/,
  },
];

export function providerInfo(id: KeyProvider) {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];
}

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function newKeyId(): string {
  const arr = new Uint8Array(8);
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < 8; i += 1) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function maskKey(key: string): string {
  if (key.length <= 8) return "••••";
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}

/** Roll a key's daily counter over to today. Returns a new object when changed. */
export function rollover(key: VaultKey, now = todayUtc()): VaultKey {
  if (key.day === now) return key;
  return { ...key, day: now, usedToday: 0, status: "ok", lastError: undefined };
}

export function rolloverAll(keys: VaultKey[], now = todayUtc()): VaultKey[] {
  return keys.map((k) => rollover(k, now));
}

export function isValidKey(provider: KeyProvider, raw: string): boolean {
  const info = providerInfo(provider);
  return info.pattern.test(raw.trim());
}

export function eligibleKeys(keys: VaultKey[]): VaultKey[] {
  const now = todayUtc();
  return keys
    .map((k) => rollover(k, now))
    .filter((k) => k.status !== "limited" && k.status !== "invalid");
}

export async function loadVault(): Promise<VaultKey[]> {
  try {
    const stored = await db.getKv<VaultKey[]>(VAULT_KV);
    if (Array.isArray(stored)) {
      const migrated = rolloverAll(stored);
      // Migrate legacy single Gemini key if vault is empty.
      if (migrated.length === 0) {
        const legacy = await db.getKv<string>("geminiKey");
        if (typeof legacy === "string" && legacy.trim()) {
          return [
            {
              id: newKeyId(),
              provider: "gemini",
              label: "My Gemini key",
              key: legacy.trim(),
              model: "",
              status: "ok",
              day: todayUtc(),
              usedToday: 0,
            },
          ];
        }
      }
      return migrated;
    }
  } catch {
    // fall through
  }
  // Legacy migration path when kv store has no vault array.
  try {
    const legacy = await db.getKv<string>("geminiKey");
    if (typeof legacy === "string" && legacy.trim()) {
      return [
        {
          id: newKeyId(),
          provider: "gemini",
          label: "My Gemini key",
          key: legacy.trim(),
          model: "",
          status: "ok",
          day: todayUtc(),
          usedToday: 0,
        },
      ];
    }
  } catch {
    // ignore
  }
  return [];
}

export async function saveVault(keys: VaultKey[]): Promise<void> {
  await db.setKv(VAULT_KV, keys);
}

export function markKeyResult(
  keys: VaultKey[],
  id: string,
  status: KeyStatus,
  model?: string,
  increment = false,
): VaultKey[] {
  const now = todayUtc();
  return keys.map((k) => {
    if (k.id !== id) return rollover(k, now);
    const rolled = rollover(k, now);
    return {
      ...rolled,
      status,
      usedToday: increment ? rolled.usedToday + 1 : rolled.usedToday,
      model: model && model.trim() ? model : rolled.model,
      lastError: status === "ok" ? undefined : rolled.lastError,
    };
  });
}
