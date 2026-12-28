import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.skydriver.app",
  appName: "PocketPilot",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    // Native HTTP bridge for client-side page reading (https only, checked).
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
