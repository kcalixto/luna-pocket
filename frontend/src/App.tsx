import { useEffect, useState } from 'react'
import { apiGet } from './api/client'

type ApiState = 'verificando' | 'ok' | 'indisponivel'

const ROTULO: Record<ApiState, string> = {
  verificando: 'Verificando a API…',
  ok: 'API ok',
  indisponivel: 'API indisponível',
}

// Tela provisória da fundação (feature 00): marca e o estado da API.
// A casca real do app chega na feature 04.
export default function App() {
  const [api, setApi] = useState<ApiState>('verificando')

  useEffect(() => {
    let ativo = true
    // confere o corpo, não só o status: se /api/health cair no comportamento
    // do site, o CloudFront devolve o index.html com 200
    apiGet('/health')
      .then(async (res) => {
        const body: unknown = res.ok ? await res.json() : null
        const ok = typeof body === 'object' && body !== null && (body as { status?: unknown }).status === 'ok'
        if (ativo) setApi(ok ? 'ok' : 'indisponivel')
      })
      .catch(() => ativo && setApi('indisponivel'))
    return () => {
      ativo = false
    }
  }, [])

  return (
    <main className="app-coluna">
      {/* ícone moon do Lucide preenchido com a cor lua (03-design-system.md) */}
      <img className="marca-lua" src="/lua.svg" alt="" width="120" height="120" />
      <h1 className="marca-nome">Luna</h1>
      <p className="marca-frase">A conta conjunta da casa, em paz.</p>
      <output className="estado-api">{ROTULO[api]}</output>
    </main>
  )
}
