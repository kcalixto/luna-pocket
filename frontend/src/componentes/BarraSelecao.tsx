import { X } from 'lucide-react'
import { formatarReais } from '../dinheiro'

type Props = { quantidade: number; total: number; onSair: () => void }

// A barra do modo de seleção da Home (feature 22): fixa acima das abas, com
// quantas contas estão marcadas, quanto somam e o x para sair. O <output>
// anuncia cada mudança ao leitor de tela.
export default function BarraSelecao({ quantidade, total, onSair }: Props) {
  return (
    <div className="barra-selecao">
      <output className="barra-selecao-texto" aria-live="polite">
        <span className="barra-selecao-contagem">{quantidade === 1 ? '1 selecionada' : `${quantidade} selecionadas`}</span>
        <strong className="barra-selecao-total">{formatarReais(total)}</strong>
      </output>
      <button type="button" className="botao-icone" aria-label="Sair da seleção" onClick={onSair}>
        <X size={22} aria-hidden="true" />
      </button>
    </div>
  )
}
