import { ChevronLeft, Eye } from 'lucide-react'
import { type CSSProperties, useId } from 'react'
import type { User } from '../../api/auth'

type Props = { pessoa: User; onVoltar: () => void }

// Faixa da home da outra pessoa (HomeOutro.png), na cor dela. O texto usa o
// nome no lugar do "dela" do design (decisão do dono, 2026-12-18).
export default function FaixaOutro({ pessoa, onVoltar }: Props) {
  const titulo = useId()
  return (
    <section className="faixa-outro" aria-labelledby={titulo} style={{ '--cor-pessoa': pessoa.color } as CSSProperties}>
      <Eye size={22} className="faixa-outro-icone" aria-hidden="true" />
      <div className="faixa-outro-corpo">
        <h2 id={titulo} className="faixa-outro-titulo">
          Você está vendo a home de {pessoa.name}
        </h2>
        <p className="faixa-outro-texto">Dá para separar e pagar as contas de {pessoa.name}. Os saques são só leitura.</p>
        <button type="button" className="faixa-outro-voltar" onClick={onVoltar}>
          <ChevronLeft size={18} aria-hidden="true" />
          Voltar para a minha home
        </button>
      </div>
    </section>
  )
}
