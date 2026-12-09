// The assets-only Worker that serves the built site from .cloudflare/output/v1/, which
// gameViteConfig writes with @cloudflare/vite-plugin and Delivery Kit's protected workflow deploys.
import { defineConfig } from "@cloudflare/config/public";

export default defineConfig({
  accountId: "90f23a78b62eb9571a3fd6c296d15f30",
  worker: {
    compatibilityDate: "2026-11-10",
    domains: ["navigator.adabekele.com"],
    name: "ada-the-navigator",
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true },
    },
    previewUrls: false,
    workersDev: false,
  },
});
