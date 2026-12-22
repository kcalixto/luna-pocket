import { Circle, CircleCheck } from 'lucide-react'
import type { User } from '../api/auth'
import type { Categoria } from '../api/categorias'
import type { DespesaConta } from '../api/despesas'
import { dataCurta, formatarReais } from '../dinheiro'
import { nomeComParcela } from '../telas/despesa/textos'
import Avatar from './Avatar'
import Ladrilho from './Ladrilho'
import MarcadorEstado from './MarcadorEstado'

type Props = {
  despesa: DespesaConta
  categoria?: Categoria
  pessoa?: User
  onAbrir: () => void // o Detalhe
  onAcao: () => void // Separar (pendente) ou Pagar (separada)
  // modo seleção da Home (feature 22): definida = selecionando. O toque marca
  // ou desmarca (onMarcar) e a pílula dá lugar ao marcador
  marcada?: boolean
  onMarcar?: () => void
}

const ESTADO = { pending: 'Pendente', reserved: 'Separada', paid: 'Paga' } as const

// Linha de despesa (03-design-system.md, Main.png): ladrilho com o selo da
// pessoa efetiva, nome (" · 3/10" na parcela), meta com o estado e o
// vencimento, o valor efetivo e a pílula do próximo passo. Tudo derivado vem
// pronto da API (ADR 0004). O corpo e a pílula são botões irmãos.
export default function LinhaDespesa({ despesa: d, categoria, pessoa, onAbrir, onAcao, marcada, onMarcar }: Props) {
  const nome = nomeComParcela(d)
  // paga não vence mais: "Paga · 05/12" (as pagas da Gestão, 13)
  const meta = d.status === 'paid' ? `Paga · ${dataCurta(d.date)}` : `${ESTADO[d.status]} · ${d.overdue ? 'venceu' : 'vence'} ${dataCurta(d.date)}`
  const selecionando = marcada !== undefined
  return (
    <div className={selecionando ? `linha-despesa selecionando${marcada ? ' marcada' : ''}` : 'linha-despesa'}>
      <button
        type="button"
        className="linha-despesa-corpo"
        aria-label={`${nome}: ${meta}${pessoa ? `, conta para ${pessoa.name}` : ''}`}
        aria-pressed={selecionando ? marcada : undefined}
        onClick={selecionando ? onMarcar : onAbrir}
      >
        <span className="ladrilho-com-selo">
          <Ladrilho cor={categoria?.color ?? '#8790AD'} icone={categoria?.icon ?? 'ellipsis'} />
          {pessoa && <Avatar nome={pessoa.name} cor={pessoa.color} tamanho={20} rotulo={`Conta para ${pessoa.name}`} className="selo-avatar" />}
        </span>
        <span className="linha-despesa-texto">
          <strong className="linha-despesa-nome">{nome}</strong>
          <span className={d.overdue ? 'linha-despesa-meta atrasada' : 'linha-despesa-meta'}>
            {/* o texto ao lado já diz o estado: a forma fica só para os olhos */}
            <span className="marcador-linha" aria-hidden="true">
              <MarcadorEstado estado={d.status} atrasada={d.overdue} />
            </span>
            {meta}
          </span>
        </span>
      </button>
      <span className="linha-despesa-lado">
        <span className="linha-despesa-valor">{formatarReais(d.effective_amount)}</span>
        {selecionando && <MarcadorSelecao marcada={marcada} />}
        {!selecionando && d.status === 'pending' && (
          <button type="button" className="pilula pilula-separar" aria-label={`Separar ${nome}`} onClick={onAcao}>
            Separar
          </button>
        )}
        {!selecionando && d.status === 'reserved' && (
          <button type="button" className="pilula pilula-pagar" aria-label={`Pagar ${nome}`} onClick={onAcao}>
            Pagar
          </button>
        )}
      </span>
    </div>
  )
}

// o marcador redondo do modo seleção (feature 22): só para os olhos, o
// aria-pressed do corpo já diz se está marcada
export function MarcadorSelecao({ marcada }: { marcada: boolean }) {
  return (
    <span className="marcador-selecao" aria-hidden="true">
      {marcada ? <CircleCheck size={26} /> : <Circle size={26} />}
    </span>
  )
}
