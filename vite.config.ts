import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // A API (.NET) e os testes ficam no mesmo repositório; não vigiar seus arquivos de build
    watch: { ignored: ['**/api/**', '**/api.Tests/**'] },
  },
  build: {
    rollupOptions: {
      output: {
        // Bibliotecas grandes em arquivos separados: ficam em cache entre deploys
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          vendor: ['axios', 'zustand', 'lucide-react'],
        },
      },
    },
  },
})
