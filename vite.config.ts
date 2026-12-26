import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Completes src/offline.js with the page of this build and the files it needs. */
const offline: Plugin = {
  name: "offline", apply: "build", enforce: "post",
  generateBundle(_, bundle) {
    const page = bundle["index.html"], files = Object.keys(bundle).filter((name) => name.startsWith("assets/"));
    if (page?.type !== "asset" || files.length < 2) throw new Error("sw.js needs the finished page and its files");
    const source = readFileSync("src/offline.js", "utf8")
      .replace('"%PAGE%"', () => JSON.stringify(String(page.source))).replace('"%FILES%"', () => JSON.stringify(files));
    this.emitFile({ type: "asset", fileName: "sw.js", source });
  },
};

// Relative base: the app also works under /beleggen/ on GitHub Pages.
export default defineConfig({ base: "./", plugins: [react(), offline] });
