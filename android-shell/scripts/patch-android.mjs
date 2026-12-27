// Prepare the Capacitor-generated Android project in CI:
// - add microphone permission and Android 11+ speech-recognizer discovery
// - install the native Android speech plugin and register it in MainActivity
// - add Stage 2 phone control: AccessibilityService, test screen, config XML,
//   strings, and an app-launch query so open_app can find launchable apps
// - brand the app PocketPilot and inject the adaptive launcher icon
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
// Brand: the visible app name is PocketPilot. Internal ids, package name and
// storage keys stay "skydriver" so existing installs and data keep working.
strings = strings.replaceAll("Skydriver", "PocketPilot");
const extraStrings = [
  ["skydriver_accessibility_label", "PocketPilot phone control"],
  [
    "skydriver_accessibility_description",
    "PocketPilot reads the text on your screen and can tap, type, scroll and go back for tasks you start. It does not take screenshots.",
  ],
  ["skydriver_test_screen_label", "PocketPilot test screen"],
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

// PocketPilot adaptive launcher icon (vector). minSdk is 26, so every supported
// phone uses this adaptive icon instead of the old mipmap PNG files.
const drawableDir = resolve(androidApp, "res/drawable");
const adaptiveDir = resolve(androidApp, "res/mipmap-anydpi-v26");
const valuesDir = resolve(androidApp, "res/values");
await mkdir(drawableDir, { recursive: true });
await mkdir(adaptiveDir, { recursive: true });
await mkdir(valuesDir, { recursive: true });
await writeFile(
  resolve(drawableDir, "pp_icon_foreground.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="560"
    android:viewportHeight="560">
    <group android:translateX="24" android:translateY="24">
        <!-- phone body -->
        <path android:fillColor="#FFFFFF" android:pathData="M202,92 H310 A44,44 0 0 1 354,136 V376 A44,44 0 0 1 310,420 H202 A44,44 0 0 1 158,376 V136 A44,44 0 0 1 202,92 Z" />
        <!-- screen -->
        <path android:fillColor="#0E1438" android:pathData="M202,118 H310 A28,28 0 0 1 338,146 V358 A28,28 0 0 1 310,386 H202 A28,28 0 0 1 174,358 V146 A28,28 0 0 1 202,118 Z" />
        <!-- speaker -->
        <path android:fillColor="#A5B4FC" android:pathData="M233,103 H279 A5,5 0 0 1 279,113 H233 A5,5 0 0 1 233,103 Z" />
        <!-- paper plane (pilot) -->
        <path android:fillColor="#FFFFFF" android:pathData="M312,196 L206,248 L254,260 L282,300 Z" />
        <path android:fillColor="#7DD3FC" android:pathData="M254,260 L312,196 L282,300 Z" />
    </group>
</vector>
`,
);
const adaptiveIcon = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@drawable/pp_icon_foreground"/>
    <monochrome android:drawable="@drawable/pp_icon_foreground"/>
</adaptive-icon>
`;
await writeFile(resolve(adaptiveDir, "ic_launcher.xml"), adaptiveIcon);
await writeFile(resolve(adaptiveDir, "ic_launcher_round.xml"), adaptiveIcon);
await writeFile(
  resolve(valuesDir, "ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#3D2BD8</color>
</resources>
`,
);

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

// Visible test-screen text uses the new brand. Class and package names stay skydriver.
const testActivityPath = resolve(appPackageDir, "SkydriverTestActivity.kt");
let testActivity = await readFile(testActivityPath, "utf8");
testActivity = testActivity
  .replaceAll("Skydriver test screen", "PocketPilot test screen")
  .replaceAll("Skydriver phone control", "PocketPilot phone control")
  .replaceAll("Skydriver typed this", "PocketPilot typed this");
await writeFile(testActivityPath, testActivity);

console.log("Android manifest: microphone, speech queries, accessibility service, test screen ready");
console.log("Android native: speech + phone control plugins copied and registered");
