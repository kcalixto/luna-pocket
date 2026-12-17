import { useCallback, useEffect, useState } from 'react'
import { type Me, me } from './api/auth'
import Carregando from './componentes/Carregando'
import Casca from './componentes/Casca'
import Estrelas from './componentes/Estrelas'
import Login from './telas/Login'

type Estado = { tipo: 'carregando' } | { tipo: 'anonimo' } | { tipo: 'dentro'; me: Me }

// O app abre perguntando quem está dentro (/api/me), que também traz os dois
// usuários e o "hoje". Depois do login, pergunta de novo pelo mesmo motivo.
export default function App() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' })

  const perguntar = useCallback(async () => {
    const m = await me()
    setEstado(m ? { tipo: 'dentro', me: m } : { tipo: 'anonimo' })
  }, [])

  useEffect(() => {
    let ativo = true
    me().then((m) => {
      if (ativo) setEstado(m ? { tipo: 'dentro', me: m } : { tipo: 'anonimo' })
    })
    return () => {
      ativo = false
    }
  }, [])

  return (
    <>
      <Estrelas />
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'anonimo' && (
        <Login
          onEntrar={() => {
            setEstado({ tipo: 'carregando' })
            void perguntar()
          }}
        />
      )}
      {estado.tipo === 'dentro' && <Casca me={estado.me} onSair={() => setEstado({ tipo: 'anonimo' })} />}
    </>
  )
}
