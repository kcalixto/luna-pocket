import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { logout } from '../api/auth'
import BarraSuperior from '../componentes/BarraSuperior'

type Props = { onSair: () => void }

// Por ora só o Sair. Perfil chega na 06 e categorias na 05.
export default function Ajustes({ onSair }: Props) {
  const [erro, setErro] = useState(false)
  const [saindo, setSaindo] = useState(false)

  async function sair() {
    if (saindo) return
    setSaindo(true)
    setErro(false)
    try {
      if (await logout()) onSair()
      else setErro(true)
    } finally {
      setSaindo(false)
    }
  }

  return (
    <>
      <BarraSuperior titulo="Ajustes" />
      <div className="ajustes">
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
