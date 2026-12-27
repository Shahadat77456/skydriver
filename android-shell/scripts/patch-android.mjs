// Add microphone permissions to the Capacitor-generated Android project in CI.
// Capacitor's WebChromeClient asks for RECORD_AUDIO at runtime when hold-to-talk starts.

import { readFile, writeFile } from "node:fs/promises";

const manifestPath = "android/app/src/main/AndroidManifest.xml";
let xml = await readFile(manifestPath, "utf8");

if (!xml.includes("android.permission.RECORD_AUDIO")) {
  const permissions = [
    "    <!-- Hold-to-talk voice input. Capacitor asks the runtime permission when the mic starts. -->",
    '    <uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '    <uses-feature android:name="android.hardware.microphone" android:required="false" />',
  ].join("\n");
  if (!xml.includes("</manifest>")) throw new Error("AndroidManifest.xml has no </manifest>");
  xml = xml.replace("</manifest>", `${permissions}\n</manifest>`);
  await writeFile(manifestPath, xml);
}

console.log("Android manifest: microphone permission ready");
