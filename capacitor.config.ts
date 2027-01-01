import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "io.github.chansoo1280.kiyo",
  appName: "KIYO",
  webDir: "dist",
  android: {
    loggingBehavior: "none",
  },
  ios: {
    loggingBehavior: "none",
  },
  plugins: {
    KiyoAutofill: {},
  },
};

export default config;
