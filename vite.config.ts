import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative base: the app also works under /beleggen/ on GitHub Pages.
export default defineConfig({ base: "./", plugins: [react()] });
