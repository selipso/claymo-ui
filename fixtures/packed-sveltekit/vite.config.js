import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import { claymoIcons } from "@claymo/iconify/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [claymoIcons({ framework: "svelte" }), sveltekit({ adapter: adapter() })],
});
