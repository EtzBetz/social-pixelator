import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue()],
  // Relative paths, because GitHub Pages serves the app from a subfolder.
  base: './',
})
