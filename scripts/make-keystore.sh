#!/usr/bin/env bash
# Create the PocketPilot Android release signing key on your own computer.
# The key and passwords stay on your computer and in GitHub repository secrets.
# Never commit the keystore, the .base64 file or the passwords.

set -euo pipefail

KEYSTORE="${1:-pocketpilot-release.jks}"
ALIAS="${2:-pocketpilot}"

if ! command -v keytool >/dev/null 2>&1; then
  echo "keytool was not found. Install a JDK (Java 21) first."
  exit 1
fi
if [ -e "$KEYSTORE" ]; then
  echo "$KEYSTORE already exists. Move it first if you want a new key."
  exit 1
fi

echo "This creates $KEYSTORE with alias $ALIAS."
echo "Use a strong password (at least 12 characters) and save it in a password manager."
read -r -s -p "Keystore password: " STORE_PASS; echo
read -r -s -p "Repeat password: " STORE_PASS_2; echo
[ "$STORE_PASS" = "$STORE_PASS_2" ] || { echo "Passwords do not match."; exit 1; }
[ "${#STORE_PASS}" -ge 12 ] || { echo "Use at least 12 characters."; exit 1; }

keytool -genkeypair -v -keystore "$KEYSTORE" -alias "$ALIAS" \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -storepass "$STORE_PASS" -keypass "$STORE_PASS" \
  -dname "CN=PocketPilot, O=PocketPilot, C=RW"

base64 < "$KEYSTORE" | tr -d '\n' > "$KEYSTORE.base64"

echo
echo "Done. Keep these safe:"
echo "  $KEYSTORE          the signing key (make a backup; if it is lost you cannot update signed installs)"
echo "  $KEYSTORE.base64   temporary copy for GitHub secrets (delete after adding the secret)"
echo
echo "Add these as GitHub repository secrets:"
echo "  Repository -> Settings -> Secrets and variables -> Actions -> New repository secret"
echo "    ANDROID_KEYSTORE_BASE64   = the full text of $KEYSTORE.base64"
echo "    ANDROID_KEYSTORE_PASSWORD = the password you typed"
echo "    ANDROID_KEY_ALIAS         = $ALIAS"
echo "    ANDROID_KEY_PASSWORD      = the password you typed"
echo
echo "Then push to main or run Actions -> Android APK -> Run workflow."
echo "When the workflow succeeds it publishes a signed APK at release tag android-latest."
echo "After the secret is saved, delete $KEYSTORE.base64."
