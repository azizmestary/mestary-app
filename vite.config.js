import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Set the BUILD_TARGET environment variable to "booking" on a SEPARATE deployment
// (e.g. a second Vercel project pointed at the same repo) to give customers their
// own distinctly-named/branded installable app, independent from the staff app.
// Leave it unset for the normal staff app build.
const isBookingBuild = process.env.BUILD_TARGET === "booking";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.png", "apple-touch-icon.png"],
      manifest: isBookingBuild
        ? {
            name: "احجز موعدك — Mestary",
            short_name: "حجز Mestary",
            description: "احجز موعدك في Mestary مباشرة من هاتفك",
            start_url: "/book",
            display: "standalone",
            background_color: "#0A0A0A",
            theme_color: "#0A0A0A",
            orientation: "portrait",
            icons: [
              { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
              { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
            ],
          }
        : {
            name: "Mestary — إدارة صالون الحلاقة",
            short_name: "Mestary",
            description: "تطبيق إدارة شامل لصالونات الحلاقة",
            start_url: ".",
            display: "standalone",
            background_color: "#0A0A0A",
            theme_color: "#0A0A0A",
            orientation: "portrait",
            icons: [
              { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
              { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
            ],
          },
      workbox: {
        // App shell only — never cache Firestore/API calls, so staff always see live business data
        globPatterns: ["**/*.{js,css,html,png,svg}"],
        navigateFallbackDenylist: [/^\/\.well-known\//],
      },
    }),
  ],
});
