import { X } from 'lucide-react'
import { formatarReais } from '../dinheiro'

type Props = { quantidade: number; total: number; onSair: () => void } // quantidade 0 = fechada

// A barra do modo de seleção da Home (feature 22): fixa acima das abas, com
// quantas contas estão marcadas, quanto somam e o x para sair. O <output>
// fica montado (vazio e escondido) com a barra fechada: região viva só anuncia
// mudança, então a primeira seleção também é lida.
export default function BarraSelecao({ quantidade, total, onSair }: Props) {
  const aberta = quantidade > 0
  return (
    <div className={aberta ? 'barra-selecao' : 'visualmente-oculto'}>
      <output className="barra-selecao-texto" aria-live="polite">
        {aberta && (
          <>
            <span className="barra-selecao-contagem">{quantidade === 1 ? '1 selecionada' : `${quantidade} selecionadas`}</span>{' '}
            <strong className="barra-selecao-total">{formatarReais(total)}</strong>
          </>
        )}
      </output>
      {aberta && (
        <button type="button" className="botao-icone" aria-label="Sair da seleção" onClick={onSair}>
          <X size={22} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
