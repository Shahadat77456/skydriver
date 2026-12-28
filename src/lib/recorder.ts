import { baseMime } from "./audio";

export type Recording = {
  /** Stop and return the recorded audio. */
  stop: () => Promise<Blob>;
  /** Stop and throw the audio away (STOP button). */
  cancel: () => void;
};

// Browsers use different audio types: Chrome/Android record WebM, iOS Safari records MP4.
const CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export function canRecord(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined"
  );
}

function pickMime(): string {
  for (const mime of CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore and try the next type.
    }
  }
  return "";
}

export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = pickMime();
  let recorder: MediaRecorder;
  try {
    recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  } catch {
    recorder = new MediaRecorder(stream);
  }

  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: baseMime(recorder.mimeType || mime || "audio/webm") }));
    };
  });
  recorder.start();

  const cleanup = () => {
    for (const track of stream.getTracks()) track.stop();
  };

  return {
    stop: () => {
      try {
        if (recorder.state !== "inactive") recorder.stop();
      } finally {
        cleanup();
      }
      return done;
    },
    cancel: () => {
      try {
        if (recorder.state !== "inactive") recorder.stop();
      } catch {
        // The recorder is already gone.
      }
      cleanup();
    },
  };
}
