/** Audio helpers for the hold-to-talk button. */

export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const TARGET_RATE = 16000;

// Audio types we send to Gemini as recorded (listed in the Gemini audio docs, checked 25 Dec 2026).
const DIRECT_MIMES = new Set(["audio/webm", "audio/ogg", "audio/opus", "audio/wav"]);

/** MIME type without codec parameters, lower case. */
export function baseMime(mime: string): string {
  return mime.split(";")[0].trim().toLowerCase();
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result ?? "");
      const comma = url.indexOf(",");
      if (comma < 0) reject(new Error("bad blob"));
      else resolve(url.slice(comma + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

/** Rough size in bytes of decoded base64 data (used for a quick limit check). */
export function decodedSize(base64: string): number {
  const pad = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - pad;
}

/**
 * Prepare a recording for the brain. WebM/OGG/Opus/WAV go as recorded.
 * Other types (for example audio/mp4 on iOS Safari) are converted to 16 kHz mono WAV on the phone.
 */
export async function prepareAudio(blob: Blob): Promise<{ mime: string; data: string }> {
  const base = baseMime(blob.type || "audio/webm");
  if (DIRECT_MIMES.has(base)) {
    return { mime: base, data: await blobToBase64(blob) };
  }
  const wav = await toWav(blob);
  return { mime: "audio/wav", data: await blobToBase64(wav) };
}

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext;
}

async function toWav(blob: Blob): Promise<Blob> {
  const Ctor = audioContextCtor();
  if (!Ctor) throw new Error("no audio context");
  const temp = new Ctor();
  let decoded: AudioBuffer;
  try {
    decoded = await temp.decodeAudioData(await blob.arrayBuffer());
  } finally {
    void temp.close?.();
  }

  const rate = Math.min(TARGET_RATE, decoded.sampleRate);
  const length = Math.max(1, Math.ceil(decoded.duration * rate));
  const offline = new OfflineAudioContext(1, length, rate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);

  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, value < 0 ? value * 0x8000 : value * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}
