import type { User } from '../../api/auth'
import type { Categoria } from '../../api/categorias'
import type { ItemHistorico, TipoTransacao } from '../../api/historico'
import Avatar from '../../componentes/Avatar'
import Ladrilho from '../../componentes/Ladrilho'
import { sempreComSinal } from '../home/sinal'

type Props = {
  item: ItemHistorico
  categoria?: Categoria
  pessoa?: User // a pessoa da transação
  onAbrir?: () => void // sem: a linha não é botão (lançamento excluído)
}

const TIPO: Record<TipoTransacao, string> = {
  reservation: 'Separação',
  payment: 'Pagamento',
  withdrawal: 'Saque',
  repayment: 'Restituição',
  reversal: 'Estorno',
}

// "Separação", ..., ou "Estorno de pagamento" no estorno
export function tipoDe(i: ItemHistorico): string {
  // o saque sem devolução (feature 20) diz o tipo, também no estorno dele
  const nome = (k: TipoTransacao) => (k === 'withdrawal' && i.from_leftovers ? 'Saque sem devolução' : TIPO[k])
  return i.kind === 'reversal' && i.reverses_kind ? `Estorno de ${nome(i.reverses_kind).toLowerCase()}` : nome(i.kind)
}

// Linha do histórico (feature 18), no visual das linhas de conta: ladrilho da
// categoria com o selo da pessoa, o nome ("Sofá · 4/10" na parcela), o tipo
// e o valor com sinal. A estornada leva "· estornada" e o valor riscado; a de
// lançamento excluído, "· excluído", e não abre nada.
export default function LinhaHistorico({ item: i, categoria, pessoa, onAbrir }: Props) {
  const nome = i.installment ? `${i.name} · ${i.installment.n}/${i.installment.of}` : i.name
  const meta = `${tipoDe(i)}${i.reversed ? ' · estornada' : ''}${i.deleted ? ' · excluído' : ''}`
  const valor = sempreComSinal(i.amount)
  const corpo = (
    <>
      <span className="ladrilho-com-selo">
        <Ladrilho cor={categoria?.color ?? '#8790AD'} icone={categoria?.icon ?? 'ellipsis'} />
        {pessoa && <Avatar nome={pessoa.name} cor={pessoa.color} tamanho={20} rotulo={pessoa.name} className="selo-avatar" />}
      </span>
      <span className="linha-despesa-texto">
        <strong className="linha-despesa-nome">{nome}</strong>
        <span className="linha-despesa-meta">{meta}</span>
      </span>
    </>
  )
  return (
    <div className="linha-despesa linha-historico">
      {onAbrir ? (
        <button type="button" className="linha-despesa-corpo" aria-label={`${nome}: ${meta}, ${valor}${pessoa ? `, ${pessoa.name}` : ''}`} onClick={onAbrir}>
          {corpo}
        </button>
      ) : (
        <div className="linha-despesa-corpo">{corpo}</div>
      )}
      <span className="linha-despesa-lado">
        <span className={i.amount < 0 ? 'linha-despesa-valor' : 'linha-despesa-valor entrada'}>{i.reversed ? <s>{valor}</s> : valor}</span>
      </span>
    </div>
  )
}
