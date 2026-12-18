import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// BASE is set when publishing under a sub-path (GitHub Pages: /motoryacht/); local dev stays at /
export default defineConfig({ base: process.env.BASE || '/', plugins: [react()], build: { rollupOptions: { input: { main: 'index.html', gallery: 'gallery.html' } } } })
