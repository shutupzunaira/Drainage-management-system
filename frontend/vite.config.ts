import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.VITE_DEV_API_PROXY || "http://127.0.0.1:8000";

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: null, // registered manually in src/lib/pwa.ts after first paint
        includeAssets: ["favicon.svg", "apple-touch-icon.png", "robots.txt"],
        manifest: {
          name: "AquaTrace — Campus Water Health",
          short_name: "AquaTrace",
          description:
            "Scan, log and fix campus drains, manholes, sumps, rainwater pits and ponds at BMSIT&M.",
          theme_color: "#04111f",
          background_color: "#04111f",
          display: "standalone",
          orientation: "portrait",
          start_url: "/app",
          scope: "/",
          categories: ["utilities", "education"],
          icons: [
            { src: "/pwa-192.png", sizes: "192x192", type: "image/png" },
            { src: "/pwa-512.png", sizes: "512x512", type: "image/png" },
            { src: "/pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
          shortcuts: [{ name: "Scan a site", url: "/scan", icons: [{ src: "/pwa-192.png", sizes: "192x192" }] }],
        },
        workbox: {
          navigateFallback: "/index.html",
          navigateFallbackDenylist: [/^\/api\//],
          globPatterns: ["**/*.{js,css,html,svg,png,woff2,webmanifest}"],
          // Heavy, online-only chunks (3D hero, admin charts, maps) are fetched on demand instead.
          globIgnores: ["**/HeroScene-*.js", "**/charts-*.js", "**/leaflet-*.js", "**/MapPage-*.js", "**/MapPicker-*.js", "**/DashboardPage-*.js", "**/ReportsPage-*.js"],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.hostname.endsWith("tile.openstreetmap.org"),
              handler: "CacheFirst",
              options: {
                cacheName: "osm-tiles",
                expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 14 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ url }) =>
                url.hostname === "res.cloudinary.com" || url.pathname.startsWith("/api/v1/media/"),
              handler: "StaleWhileRevalidate",
              options: {
                cacheName: "photos",
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ url }) => /\/api\/v1\/sites\/[A-Z]{2}-\d+\/qr\.(svg|png)$/.test(url.pathname),
              handler: "CacheFirst",
              options: { cacheName: "qr", expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 } },
            },
            {
              urlPattern: ({ url, request }) =>
                request.method === "GET" &&
                /\/api\/v1\/(sites|public\/config|logs\/mine)/.test(url.pathname),
              handler: "NetworkFirst",
              options: { cacheName: "api-read", networkTimeoutSeconds: 4, expiration: { maxEntries: 80 } },
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
      port: 5173,
      proxy: { "/api": { target: apiTarget, changeOrigin: true } },
    },
    preview: {
      port: 4173,
      proxy: { "/api": { target: apiTarget, changeOrigin: true } },
    },
    build: {
      target: "es2022",
      cssCodeSplit: true,
      sourcemap: false,
      chunkSizeWarningLimit: 900,
    },
  };
});
