import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['favicon.svg'],
    manifest: {
      name: 'NutriPomar', short_name: 'NutriPomar', description: 'Seu planejamento alimentar com leveza',
      theme_color: '#eff7e8', background_color: '#eff7e8', display: 'standalone',
      icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }]
    }
  })],
  server: { host: '0.0.0.0', port: 3000 }
})
