import type { RegisterSWOptions } from 'vite-plugin-pwa/types'

export type RegisterSW = (options: RegisterSWOptions) => (reloadPage?: boolean) => Promise<void>

// O service worker abre o app do próprio cache (precache), sem passar pela
// rede: versão nova só aparece quando o SW novo assume. Com autoUpdate, o
// registerSW do plugin recarrega a página nessa hora. Aqui: registrar já na
// abertura e procurar versão nova sempre que o app volta para a tela (o PWA
// instalado é retomado, não recarregado, então nunca procuraria sozinho).
export function registrarAtualizacoes(register: RegisterSW): void {
  register({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void registration.update()
      })
    },
  })
}
