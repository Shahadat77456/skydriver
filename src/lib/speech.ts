import { registerPlugin } from "@capacitor/core";
import { isNativeShell } from "./api";

type SpeechResult = { text: string };
type SpeechAvailability = { available: boolean };

type SkydriverSpeechPlugin = {
  isAvailable: () => Promise<SpeechAvailability>;
  start: () => Promise<SpeechResult>;
  stop: () => Promise<void>;
  cancel: () => Promise<void>;
};

const SkydriverSpeech = registerPlugin<SkydriverSpeechPlugin>("SkydriverSpeech");

export type SpeechSession = {
  /** Resolves with the final words after the user releases the button. */
  done: Promise<string>;
  /** Ask Android to finish, then wait for the words. */
  stop: () => Promise<string>;
  /** Throw the current words away (STOP button). */
  cancel: () => void;
};

/** True only inside the Android app when Android speech recognition is present. */
export async function canUseAndroidSpeech(): Promise<boolean> {
  if (!isNativeShell()) return false;
  try {
    const result = await SkydriverSpeech.isAvailable();
    return result.available === true;
  } catch {
    return false;
  }
}

/**
 * Start Android speech recognition. Call stop() when the finger lifts, or
 * cancel() for STOP. The recognizer may finish before the finger lifts; the
 * result stays ready for stop().
 */
export function startAndroidSpeech(): SpeechSession {
  const done = SkydriverSpeech.start().then((result) => String(result?.text ?? "").trim());
  // Avoid an unhandled rejection if the recognizer fails before stop() is called.
  done.catch(() => {});
  return {
    done,
    stop: async () => {
      try {
        await SkydriverSpeech.stop();
      } catch {
        // The final result promise below reports the useful error.
      }
      return done;
    },
    cancel: () => {
      void SkydriverSpeech.cancel().catch(() => {});
    },
  };
}

/** Map a native speech error to a locale key. */
export function speechErrorKey(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (message.includes("mic_denied")) return "status.micDenied";
  if (message.includes("network")) return "status.voiceNetwork";
  if (message.includes("no_match") || message.includes("speech_failed") || message.includes("cancelled")) {
    return "status.voiceNoMatch";
  }
  return "status.voiceFailed";
}
