import { Check, ChevronRight, HandCoins, Moon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import Folha from '../../componentes/Folha'
import { formatarReais } from '../../dinheiro'
import type { AcaoLote, TipoAcao } from './lote'

type Props = {
  acoes: AcaoLote[]
  fora: number // marcadas sem ação nenhuma (paga, ou saque da outra pessoa)
  onEscolher: (acao: AcaoLote) => void
  onFechar: () => void
}

const VISUAL: Record<TipoAcao, { nome: string; Icone: LucideIcon }> = {
  separar: { nome: 'Separar', Icone: Moon },
  pagar: { nome: 'Pagar', Icone: Check },
  restituir: { nome: 'Restituir', Icone: HandCoins },
}

// Folha que a barra da seleção abre (feature 25): uma linha por ação
// possível, cada uma só com as contas a que se aplica. Tocar pede a
// confirmação (ConfirmarLote).
export default function AcoesLote({ acoes, fora, onEscolher, onFechar }: Props) {
  return (
    <Folha titulo="Ações da seleção" onFechar={onFechar}>
      <div className="opcoes-lancamento">
        {acoes.map((a) => {
          const { nome, Icone } = VISUAL[a.tipo]
          return (
            <button key={a.tipo} type="button" className={`opcao-lancamento acao-lote acao-${a.tipo}`} onClick={() => onEscolher(a)}>
              <span className="opcao-lancamento-icone" aria-hidden="true">
                <Icone size={24} />
              </span>
              <span className="opcao-lancamento-texto">
                <span>{a.itens.length === 1 ? '1 selecionada' : `${a.itens.length} selecionadas`}</span>{' '}
                <strong>{`${nome} ${formatarReais(a.total)}`}</strong>
              </span>
              <ChevronRight size={20} className="opcao-lancamento-seta" aria-hidden="true" />
            </button>
          )
        })}
        {fora > 0 && (
          <p className="dialogo-alcance-nota">{`${fora === 1 ? '1 fica' : `${fora} ficam`} de fora: conta paga ou saque da outra pessoa.`}</p>
        )}
      </div>
    </Folha>
  )
}
