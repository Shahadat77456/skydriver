import { AgentError, askAgent, type AgentInput, type AgentReply } from "./agent";
import type { VaultKey } from "./keyVault";
import { eligibleKeys, rolloverAll } from "./keyVault";

export type KeyUpdate = (id: string, status: VaultKey["status"], model?: string, increment?: boolean) => void;

export type FallbackResult = {
  reply: AgentReply;
  usedKey: VaultKey | null;
  shared: boolean;
};

const ROTATE_CODES = new Set(["key_limited", "key_invalid", "model_not_found", "unsupported_provider"]);

/**
 * Run one agent request. Try eligible saved keys first (in vault order). On a
 * key-specific failure, mark that key and move to the next. If no saved key
 * works, fall back to Skydriver's shared key. Throws on network/other errors.
 */
export async function askWithFallback(args: {
  keys: VaultKey[];
  input: AgentInput;
  signal?: AbortSignal;
  onKeyResult: KeyUpdate;
  /** Called before each HTTP request to the Worker (counts AI calls per task). */
  onCall?: () => void;
}): Promise<FallbackResult> {
  const now = new Date().toISOString().slice(0, 10);
  const keys = rolloverAll(args.keys, now);
  const candidates = eligibleKeys(keys);

  for (const key of candidates) {
    try {
      const reply = await askAgent({ ...args.input, key }, args.signal, args.onCall);
      args.onKeyResult(key.id, "ok", reply.model, true);
      return { reply, usedKey: key, shared: false };
    } catch (error) {
      if (error instanceof AgentError && ROTATE_CODES.has(error.code)) {
        const status = error.code === "key_limited" ? "limited" : "invalid";
        args.onKeyResult(key.id, status, undefined, false);
        continue;
      }
      throw error;
    }
  }

  const reply = await askAgent({ ...args.input }, args.signal, args.onCall);
  return { reply, usedKey: null, shared: true };
}
