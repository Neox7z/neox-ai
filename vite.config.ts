import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

const host = process.env.TAURI_DEV_HOST;
const isGitHubPages = process.env.GITHUB_PAGES === "true";

export default defineConfig(async () => ({
  base: isGitHubPages ? "/neox-ai/" : "/",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["neox-icon.svg"],
      manifest: {
        name: "Neox AI",
        short_name: "Neox",
        description: "AI Agent Workstation — chat-first mobile shell",
        theme_color: "#07080c",
        background_color: "#07080c",
        display: "standalone",
        orientation: "portrait-primary",
        start_url: isGitHubPages ? "/neox-ai/" : "/",
        scope: isGitHubPages ? "/neox-ai/" : "/",
        icons: [
          {
            src: "neox-icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,svg,woff2}"],
        navigateFallback: isGitHubPages ? "/neox-ai/index.html" : "index.html",
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  envPrefix: ["VITE_", "TAURI_"],
  build: {
    target: process.env.TAURI_ENV_PLATFORM === "windows" ? "chrome105" : "safari13",
    minify: !process.env.TAURI_DEBUG ? "esbuild" : false,
    sourcemap: !!process.env.TAURI_DEBUG,
  },
}));
