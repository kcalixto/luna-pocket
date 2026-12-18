// Sem conexão ou não (feature 16). O app está offline quando o navegador diz
// que está, ou quando a última leitura da API veio do cache do service worker
// (cabeçalho x-luna-cache: hit, src/pwa-config.ts): o que aparece é o último
// estado salvo e as ações não vão funcionar. Uma leitura da rede volta a online.
type Ouvinte = () => void

let doCache = false
const ouvintes = new Set<Ouvinte>()

// a conexão voltou: a marca da última leitura do cache não vale mais, senão a
// faixa ficaria presa numa tela que não relê (Ajustes); registrado antes dos
// ouvintes, roda antes deles
window.addEventListener('online', () => {
  doCache = false
})

export function estaOffline(): boolean {
  return doCache || !navigator.onLine
}

function avisar() {
  for (const o of ouvintes) o()
}

// o apiGet informa de onde veio cada leitura
export function leituraDoCache(veio: boolean): void {
  if (veio === doCache) return
  doCache = veio
  avisar()
}

// avisa a cada mudança (leituras e eventos online/offline do navegador)
export function ouvirConexao(ouvinte: Ouvinte): () => void {
  ouvintes.add(ouvinte)
  window.addEventListener('online', ouvinte)
  window.addEventListener('offline', ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
    window.removeEventListener('online', ouvinte)
    window.removeEventListener('offline', ouvinte)
  }
}

// avisa quando a conexão volta: as telas abertas recarregam
export function ouvirVolta(voltou: () => void): () => void {
  window.addEventListener('online', voltou)
  return () => window.removeEventListener('online', voltou)
}
