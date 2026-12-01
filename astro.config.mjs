// @ts-check
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://megnath.com",
  integrations: [
    react(),
    sitemap({ filter: (page) => !page.endsWith("/blog/") }),
  ],
  vite: { plugins: [tailwindcss()] },
});
