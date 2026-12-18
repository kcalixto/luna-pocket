/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { manifest, regraDaApi } from './src/pwa-config.ts'

// CSP via <meta> só no build: o dev server precisa de HMR e inline que a
// política bloquearia. Tudo é da mesma origem: a API vem pelo CloudFront em
// /api (ADR 0003) e as fontes são servidas do próprio site.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "connect-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data:",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

function cspOnBuild(): Plugin {
  return {
    name: 'csp-on-build',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`)
    },
  }
}

// O vite dev repassa /api para o backend local (make -C backend run). Para
// apontar para dev, use LUNA_API_PROXY=https://<cloudfront-de-dev>.
const apiProxy = process.env.LUNA_API_PROXY ?? 'http://localhost:8080'

export default defineConfig({
  plugins: [
    react(),
    cspOnBuild(),
    VitePWA({
      registerType: 'autoUpdate',
      // o SW faz precache do shell (index, JS, CSS, fontes, ícones, manifest) e
      // guarda as leituras da API para abrir offline (src/pwa-config.ts). O
      // registro é feito no src/pwa.ts (recarrega quando sai versão nova)
      injectRegister: false,
      // os ícones já entram no precache pelo globPatterns (sem entrada repetida)
      includeManifestIcons: false,
      manifest,
      workbox: {
        // navegar para /api nunca cai no index.html do precache
        navigateFallbackDenylist: [/^\/api\//],
        // as leituras da API, rede primeiro (feature 16)
        runtimeCaching: [regraDaApi],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // versão nova assume na hora e apaga o precache das antigas
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: {
    proxy: {
      '/api': { target: apiProxy, changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    // o app.css passa pelo Vite nos testes: o movimento.test.ts o lê com ?raw
    css: { include: [/app\.css/] },
    server: {
      deps: {
        // ESM com imports sem extensão: o Node puro não resolve, então o
        // vitest passa o pacote pelo Vite (como o build faz)
        inline: ['animal-avatar-generator'],
      },
    },
    env: {
      // datas exibidas são locais: fixa o fuso pra suíte não depender da máquina
      TZ: 'America/Sao_Paulo',
    },
  },
})
