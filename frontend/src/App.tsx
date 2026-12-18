import { useCallback, useEffect, useRef, useState } from 'react'
import { limparCache, type LoginFailure, type Me, me, type User } from './api/auth'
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
  // sobe a cada perfil salvo: um /api/me que saiu antes chega com o perfil
  // velho e é descartado
  const perfilVersao = useRef(0)

  const entrou = useCallback(async () => {
    const s = await me()
    setEstado(s.tipo === 'dentro' ? { tipo: 'dentro', me: s.me } : { tipo: 'anonimo', aviso: s.tipo === 'offline' ? 'offline' : 'server' })
  }, [])

  // perfil salvo em Ajustes: troca o usuário e o item dele na lista, sem
  // perguntar de novo ao /api/me (o resto do app já mostra o avatar novo)
  const perfilSalvo = useCallback((u: User) => {
    perfilVersao.current += 1
    setEstado((e) => (e.tipo === 'dentro' ? { tipo: 'dentro', me: { ...e.me, user: u, users: e.me.users.map((x) => (x.id === u.id ? u : x)) } } : e))
  }, [])

  // saiu: o logout já apagou o cache, mas uma leitura que estava a caminho
  // pode tê-lo recriado ao chegar; apaga de novo na volta ao Login
  const saiu = useCallback(() => {
    setEstado({ tipo: 'anonimo' })
    void limparCache()
  }, [])

  useEffect(() => {
    let ativo = true
    me().then((s) => {
      if (!ativo) return
      // sem conexão e sem nada guardado: o Login avisa que falta internet
      setEstado(s.tipo === 'dentro' ? { tipo: 'dentro', me: s.me } : s.tipo === 'offline' ? { tipo: 'anonimo', aviso: 'offline' } : { tipo: 'anonimo' })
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
      const versao = perfilVersao.current
      void me().then((s) => {
        if (ativo && s.tipo === 'dentro' && versao === perfilVersao.current) setEstado({ tipo: 'dentro', me: s.me })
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
        <Casca key={mesDe(estado.me.today)} me={estado.me} onPerfilSalvo={perfilSalvo} onSair={saiu} />
      )}
    </>
  )
}
