import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        // Bibliothèques séparées du code de l'application : meilleur cache
        // navigateur entre deux déploiements, et plus de chunk > 500 kB.
        advancedChunks: {
          groups: [
            { name: 'charts', test: /node_modules[\/](recharts|d3-|victory-vendor|@reduxjs|immer|reselect|redux)/ },
            { name: 'react', test: /node_modules[\/](react|react-dom|scheduler)[\/]/ },
            { name: 'vendor', test: /node_modules/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
