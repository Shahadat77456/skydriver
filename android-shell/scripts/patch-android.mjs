// Prepare the Capacitor-generated Android project in CI:
// - add microphone permission and Android 11+ speech-recognizer discovery
// - install the native Android speech plugin and register it in MainActivity
// - add Stage 2 phone control: AccessibilityService, test screen, config XML,
//   strings, and an app-launch query so open_app can find launchable apps
// Usage: node patch-android.mjs [android project root] (default: ./android)

import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const shellRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(shellRoot, "..");
const androidRoot = process.argv[2]
  ? resolve(process.cwd(), process.argv[2])
  : resolve(shellRoot, "android");
const androidApp = resolve(androidRoot, "app/src/main");
const manifestPath = resolve(androidApp, "AndroidManifest.xml");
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

// open_app needs to see launchable apps on Android 11+.
const queriesBlock = xml.match(/<queries>[\s\S]*?<\/queries>/);
if (!queriesBlock || !queriesBlock[0].includes("android.intent.action.MAIN")) {
  if (queriesBlock) {
    xml = xml.replace(
      queriesBlock[0],
      queriesBlock[0].replace(
        "</queries>",
        '        <intent>\n            <action android:name="android.intent.action.MAIN" />\n            <category android:name="android.intent.category.LAUNCHER" />\n        </intent>\n    </queries>',
      ),
    );
  } else {
    xml = xml.replace(
      /<manifest\b[^>]*>/,
      (open) =>
        `${open}\n\n    <queries>\n        <intent>\n            <action android:name="android.intent.action.MAIN" />\n            <category android:name="android.intent.category.LAUNCHER" />\n        </intent>\n    </queries>`,
    );
  }
}

if (!xml.includes("SkydriverAccessibilityService")) {
  if (!xml.includes("</application>")) throw new Error("AndroidManifest.xml has no </application>");
  const components = `
        <!-- Stage 2 phone control. The user turns this on by hand in Android accessibility settings. -->
        <service
            android:name=".SkydriverAccessibilityService"
            android:label="@string/skydriver_accessibility_label"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"
            android:exported="false">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/skydriver_accessibility_service" />
        </service>

        <activity
            android:name=".SkydriverTestActivity"
            android:label="@string/skydriver_test_screen_label"
            android:exported="false"
            android:theme="@android:style/Theme.DeviceDefault.NoActionBar" />
`;
  xml = xml.replace("</application>", `${components}    </application>`);
}

await writeFile(manifestPath, xml);

const stringsPath = resolve(androidApp, "res/values/strings.xml");
let strings = await readFile(stringsPath, "utf8");
const extraStrings = [
  ["skydriver_accessibility_label", "Skydriver phone control"],
  [
    "skydriver_accessibility_description",
    "Skydriver reads the text on your screen and can tap, type, scroll and go back for tasks you start. It does not take screenshots.",
  ],
  ["skydriver_test_screen_label", "Skydriver test screen"],
];
for (const [name, value] of extraStrings) {
  if (!strings.includes(`name="${name}"`)) {
    strings = strings.replace(
      "</resources>",
      `    <string name="${name}">${value}</string>\n</resources>`,
    );
  }
}
await writeFile(stringsPath, strings);

const xmlDir = resolve(androidApp, "res/xml");
await mkdir(xmlDir, { recursive: true });
await writeFile(
  resolve(xmlDir, "skydriver_accessibility_service.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged|typeWindowContentChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault|flagReportViewIds|flagIncludeNotImportantViews"
    android:canPerformGestures="true"
    android:canRetrieveWindowContent="true"
    android:description="@string/skydriver_accessibility_description"
    android:notificationTimeout="100" />
`,
);

const nativeDir = resolve(repoRoot, "native/android");
const appPackageDir = resolve(androidApp, "java/com/skydriver/app");
const nativeFiles = [
  "SkydriverSpeechPlugin.kt",
  "SkydriverPhoneController.kt",
  "SkydriverPhonePlugin.kt",
  "SkydriverAccessibilityService.kt",
  "SkydriverTestActivity.kt",
  "MainActivity.java",
];
for (const file of nativeFiles) {
  await cp(resolve(nativeDir, file), resolve(appPackageDir, file));
}

console.log("Android manifest: microphone, speech queries, accessibility service, test screen ready");
console.log("Android native: speech + phone control plugins copied and registered");
