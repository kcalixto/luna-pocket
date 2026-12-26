import { ChevronUp, X } from 'lucide-react'
import { formatarReais } from '../dinheiro'

type Props = {
  quantidade: number // 0 = fechada
  total: number
  onSair: () => void
  onAcoes?: () => void // abre as ações em lote (feature 25); sem ela, nada a fazer com as marcadas
}

// A barra do modo de seleção da Home (feature 22): fixa acima das abas, com
// quantas contas estão marcadas, quanto somam e o x para sair. O <output>
// fica montado (vazio e escondido) com a barra fechada: região viva só anuncia
// mudança, então a primeira seleção também é lida. O botão das ações é irmão
// dele e cobre a contagem e o total pelo ::before: pôr o <output> dentro do
// botão trocaria o nó quando as ações aparecem e somem.
export default function BarraSelecao({ quantidade, total, onSair, onAcoes }: Props) {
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
      {aberta && onAcoes && (
        <button type="button" className="botao-icone barra-selecao-acoes" aria-label="Ações da seleção" aria-haspopup="dialog" onClick={onAcoes}>
          <ChevronUp size={22} aria-hidden="true" />
        </button>
      )}
      {aberta && (
        <button type="button" className="botao-icone" aria-label="Sair da seleção" onClick={onSair}>
          <X size={22} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
