// Prepare the Capacitor-generated Android project in CI:
// - add microphone permission and Android 11+ speech-recognizer discovery
// - install the native Android speech plugin and register it in MainActivity
// Capacitor's WebChromeClient asks for RECORD_AUDIO at runtime for the fallback recorder.

import { cp, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const shellRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(shellRoot, "..");
const manifestPath = resolve(shellRoot, "android/app/src/main/AndroidManifest.xml");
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
}

if (!xml.includes("android.speech.RecognitionService")) {
  if (!/<manifest\b[^>]*>/.test(xml)) throw new Error("AndroidManifest.xml has no <manifest>");
  xml = xml.replace(
    /<manifest\b[^>]*>/,
    (open) =>
      `${open}\n\n    <queries>\n        <intent>\n            <action android:name="android.speech.RecognitionService" />\n        </intent>\n    </queries>`,
  );
}

await writeFile(manifestPath, xml);

const nativeDir = resolve(repoRoot, "native/android");
const appPackageDir = resolve(shellRoot, "android/app/src/main/java/com/skydriver/app");
await cp(resolve(nativeDir, "SkydriverSpeechPlugin.kt"), resolve(appPackageDir, "SkydriverSpeechPlugin.kt"));
await cp(resolve(nativeDir, "MainActivity.java"), resolve(appPackageDir, "MainActivity.java"));

console.log("Android manifest: microphone, speech queries ready");
console.log("Android native: SkydriverSpeechPlugin + MainActivity registered");
