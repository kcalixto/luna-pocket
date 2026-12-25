import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { logout, type Me, type User } from '../api/auth'
import BarraSuperior from '../componentes/BarraSuperior'
import Categorias from './ajustes/Categorias'
import Perfil from './ajustes/Perfil'

type Props = { me: Me; versao: number; onPerfilSalvo: (u: User) => void; onSair: () => void }

// Meu perfil, Categorias e Sair.
export default function Ajustes({ me, versao, onPerfilSalvo, onSair }: Props) {
  const [erro, setErro] = useState(false)
  const [saindo, setSaindo] = useState(false)
  const navigate = useNavigate()

  async function sair() {
    if (saindo) return
    setSaindo(true)
    setErro(false)
    try {
      if (await logout()) {
        // o próximo login começa na Home, não em Ajustes
        navigate('/', { replace: true })
        onSair()
        return
      }
      setErro(true)
    } finally {
      setSaindo(false)
    }
  }

  return (
    <>
      <BarraSuperior titulo="Ajustes" />
      <div className="ajustes">
        <Perfil eu={me.user} outro={me.users.find((u) => u.id !== me.user.id)} onSalvo={onPerfilSalvo} />
        <Categorias versao={versao} />
        <button type="button" className="botao-secundario botao-sair" onClick={sair} disabled={saindo}>
          <LogOut size={20} aria-hidden="true" />
          Sair
        </button>
        {erro && (
          <p className="campo-erro" role="alert">
            Não deu para sair. Tente de novo.
          </p>
        )}
      </div>
    </>
  )
}
