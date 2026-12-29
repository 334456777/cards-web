import { defineConfig } from "cf/config";

export default defineConfig({
  accountId: "9c9950fbda8391a0ef1f6cf58ef09330",
  worker: {
    name: "yusteven-cards",
    compatibilityDate: "2026-12-17",
    domains: ["cards.yusteven.com"],
    workersDev: false,
    previewUrls: false,
    assets: {
      htmlHandling: "drop-trailing-slash",
      notFoundHandling: "404-page",
    },
  },
});
