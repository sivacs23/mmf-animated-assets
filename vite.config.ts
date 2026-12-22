import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

// The offline build opens by double-clicking index.html, where browsers refuse module scripts.
// So: one classic script, relative paths (which also suit GitHub Pages) and the font inside the bundle.
const classicScript: Plugin = {
  name: "classic-script",
  enforce: "post",
  transformIndexHtml: {
    order: "post",
    handler: (html) =>
      html
        .replace(/<script type="module" crossorigin/g, "<script defer")
        .replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"'),
  },
}

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), classicScript],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  build: {
    assetsInlineLimit: 200_000,
    modulePreload: false,
    chunkSizeWarningLimit: 700,
    target: ["chrome87", "safari14", "firefox90"],
    rollupOptions: {
      output: {
        format: "iife",
        entryFileNames: "assets/app-[hash].js",
        assetFileNames: "assets/app-[hash][extname]",
      },
    },
  },
})
