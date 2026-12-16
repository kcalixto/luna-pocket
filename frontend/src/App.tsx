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
    apiGet('/health')
      .then((res) => ativo && setApi(res.ok ? 'ok' : 'indisponivel'))
      .catch(() => ativo && setApi('indisponivel'))
    return () => {
      ativo = false
    }
  }, [])

  return (
    <main className="app-coluna">
      <svg className="marca-lua" aria-hidden="true" width="140" height="140" viewBox="0 0 140 140">
        <circle cx="70" cy="76" r="58" fill="var(--luna-lua)" />
        <circle cx="98" cy="56" r="54" fill="var(--luna-noite)" />
      </svg>
      <h1 className="marca-nome">Luna</h1>
      <p className="marca-frase">A conta conjunta da casa, em paz.</p>
      <output className="estado-api">{ROTULO[api]}</output>
    </main>
  )
}
