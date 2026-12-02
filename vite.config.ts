import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * PWA: passa ao service worker (dist/sw.js) a lista de todos os arquivos do build e uma versão.
 * Assim, ao instalar, o app baixa todas as páginas e abre sem internet em qualquer tela.
 */
function precacheManifest(): Plugin {
  let files: string[] = []
  let outDir = 'dist'
  return {
    name: 'af-precache-manifest',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    generateBundle(_, bundle) {
      // As telas de admin ficam de fora: só baixam quando abertas
      files = Object.keys(bundle).filter(f => f.startsWith('assets/') && !f.endsWith('.map') && !f.startsWith('assets/Admin')).map(f => '/' + f).sort()
    },
    closeBundle() {
      const sw = resolve(outDir, 'sw.js')
      if (!existsSync(sw)) return
      const source = readFileSync(sw, 'utf8')
      // Versão muda quando muda um arquivo do app ou o próprio service worker
      const version = createHash('sha256').update(files.join('|') + source).digest('hex').slice(0, 12)
      const head = `self.__PRECACHE__ = ${JSON.stringify(files)};\nself.__VERSION__ = '${version}';\n`
      writeFileSync(sw, head + source)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), precacheManifest()],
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
