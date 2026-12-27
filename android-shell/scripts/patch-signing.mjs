// Add a release signing config to the generated Capacitor Android project when
// the owner stored the keystore and passwords as GitHub Actions secrets.
// Run from android-shell/android after `cap add android` and `patch-android.mjs`.
// Passwords and the keystore path come from environment variables at build time,
// so they are never written into a committed file.

import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const gradlePath = resolve(process.cwd(), "app/build.gradle");
let gradle = await readFile(gradlePath, "utf8");

const required = [
  "ANDROID_KEYSTORE_PATH",
  "ANDROID_KEYSTORE_PASSWORD",
  "ANDROID_KEY_ALIAS",
  "ANDROID_KEY_PASSWORD",
];
for (const name of required) {
  if (!process.env[name]) throw new Error(`Missing build variable ${name}`);
}

const buildTypesAt = gradle.indexOf("buildTypes");
const releaseMatch = /release\s*\{/.exec(gradle.slice(buildTypesAt));
if (buildTypesAt < 0 || !releaseMatch) {
  throw new Error("No release build type found in app/build.gradle");
}

if (!gradle.includes("signingConfigs")) {
  gradle = gradle.replace(
    /android\s*\{/,
    `android {
    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
`,
  );
  const releaseStart = buildTypesAt;
  const releaseIndex = releaseStart + releaseMatch.index;
  gradle =
    gradle.slice(0, releaseIndex) +
    gradle.slice(releaseIndex).replace(
      /release\s*\{/,
      "release {\n            signingConfig signingConfigs.release",
    );
}

if (!gradle.includes("signingConfig signingConfigs.release")) {
  throw new Error("Could not attach the release signing config");
}

await writeFile(gradlePath, gradle);
console.log("Release signing config added");
