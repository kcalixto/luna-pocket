import { useEffect, useState } from 'react'
import { type User, logout, me } from './api/auth'
import Login from './telas/Login'

type Estado = { tipo: 'carregando' } | { tipo: 'anonimo' } | { tipo: 'dentro'; user: User }

// O app abre perguntando quem está dentro (/api/me). Depois do login, uma
// casca provisória até a Home chegar (features 04 e 06).
export default function App() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' })
  const [erroSair, setErroSair] = useState(false)

  useEffect(() => {
    let ativo = true
    me().then((m) => {
      if (ativo) setEstado(m ? { tipo: 'dentro', user: m.user } : { tipo: 'anonimo' })
    })
    return () => {
      ativo = false
    }
  }, [])

  if (estado.tipo === 'carregando') {
    return <main className="app-coluna" aria-busy="true" />
  }
  if (estado.tipo === 'anonimo') {
    return <Login onEntrar={(user) => setEstado({ tipo: 'dentro', user })} />
  }
  return (
    <main className="app-coluna">
      <img className="marca-lua" src="/lua.svg" alt="" width="96" height="96" />
      <h1 className="marca-nome marca-nome-menor">Olá, {estado.user.name}</h1>
      <p className="marca-frase">A Home chega nas próximas features.</p>
      <button
        type="button"
        className="botao-secundario"
        onClick={async () => {
          setErroSair(false)
          if (await logout()) setEstado({ tipo: 'anonimo' })
          else setErroSair(true)
        }}
      >
        Sair
      </button>
      {erroSair && (
        <p className="campo-erro" role="alert">
          Não deu para sair. Tente de novo.
        </p>
      )}
    </main>
  )
}
