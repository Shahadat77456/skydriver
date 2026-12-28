// Phase 6: 18+ and privacy notice. The answer stays on this device only.
export const PRIVACY_KEY = "skydriver.privacy.v1";

export function hasAcceptedPrivacy(): boolean {
  try {
    return localStorage.getItem(PRIVACY_KEY) === "1";
  } catch {
    return false;
  }
}

export function acceptPrivacy(): void {
  try {
    localStorage.setItem(PRIVACY_KEY, "1");
  } catch {
    // If storage is blocked, the choice lasts for this visit.
  }
}
