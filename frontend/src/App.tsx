import { useCallback, useEffect, useState } from 'react'
import { type LoginFailure, type Me, me } from './api/auth'
import Carregando from './componentes/Carregando'
import Casca from './componentes/Casca'
import Estrelas from './componentes/Estrelas'
import { mesDe } from './mes'
import Login from './telas/Login'

type Estado = { tipo: 'carregando' } | { tipo: 'anonimo'; aviso?: LoginFailure } | { tipo: 'dentro'; me: Me }

// O app abre perguntando quem está dentro (/api/me), que também traz os dois
// usuários e o "hoje". Pergunta de novo depois do login e sempre que volta
// para a tela: o PWA instalado é retomado (não recarregado), e o "hoje" pode
// ter virado de mês enquanto ele dormia.
export default function App() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' })
  const dentro = estado.tipo === 'dentro'

  const entrou = useCallback(async () => {
    const m = await me()
    setEstado(m ? { tipo: 'dentro', me: m } : { tipo: 'anonimo', aviso: 'server' })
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

  useEffect(() => {
    if (!dentro) return
    let ativo = true
    function voltou() {
      if (document.visibilityState !== 'visible') return
      // sem resposta (sem conexão ou sessão caída) não derruba a tela: a
      // próxima ação pede o login se a sessão tiver mesmo caído
      void me().then((m) => {
        if (ativo && m) setEstado({ tipo: 'dentro', me: m })
      })
    }
    document.addEventListener('visibilitychange', voltou)
    return () => {
      ativo = false
      document.removeEventListener('visibilitychange', voltou)
    }
  }, [dentro])

  return (
    <>
      <Estrelas />
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'anonimo' && (
        <Login
          // key: o aviso entra como estado inicial; sem remontar, o React
          // reaproveitaria o Login de antes (carregando → anônimo num render só)
          key={estado.aviso ?? 'sem-aviso'}
          aviso={estado.aviso}
          onEntrar={() => {
            setEstado({ tipo: 'carregando' })
            void entrou()
          }}
        />
      )}
      {estado.tipo === 'dentro' && (
        // key pelo mês atual: virou o mês, a casca recomeça no mês novo
        <Casca key={mesDe(estado.me.today)} me={estado.me} onSair={() => setEstado({ tipo: 'anonimo' })} />
      )}
    </>
  )
}
