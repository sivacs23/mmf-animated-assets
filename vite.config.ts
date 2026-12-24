import { createHash } from "crypto"
import fs from "fs"
import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

// Browsers keep files for 10 minutes. Without this tag, someone who was here just before an update gets the new page with the old player and file list.
const assets = path.resolve(import.meta.dirname, "public/assets")
const hash = createHash("sha256")
for (const f of fs.readdirSync(assets).sort()) hash.update(f).update(fs.readFileSync(path.join(assets, f)))
const version = hash.digest("hex").slice(0, 8)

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
        .replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"')
        .replace(/assets\/(files|momo-player)\.js/g, `$&?v=${version}`),
  },
}

export default defineConfig({
  base: "./",
  define: { ASSETS_VERSION: JSON.stringify(version) },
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
