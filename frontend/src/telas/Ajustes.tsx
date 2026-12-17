import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { logout } from '../api/auth'
import BarraSuperior from '../componentes/BarraSuperior'
import Categorias from './ajustes/Categorias'

type Props = { onSair: () => void }

// Categorias e Sair. O perfil chega na 06.
export default function Ajustes({ onSair }: Props) {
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
        <Categorias />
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
