import type { User } from '../api/auth'
import type { Categoria } from '../api/categorias'
import type { DespesaConta } from '../api/despesas'
import { dataCurta, formatarReais } from '../dinheiro'
import Avatar from './Avatar'
import Ladrilho from './Ladrilho'
import MarcadorEstado from './MarcadorEstado'

type Props = { despesa: DespesaConta; categoria?: Categoria; pessoa?: User }

const ESTADO = { pending: 'Pendente', reserved: 'Separada' } as const

// Linha de despesa (03-design-system.md): ladrilho com o selo da pessoa
// efetiva, nome (" · 3/10" na parcela), meta com o estado e o vencimento, e
// o valor efetivo. Tudo derivado vem pronto da API (ADR 0004); a pílula do
// próximo passo chega na feature 08.
export default function LinhaDespesa({ despesa: d, categoria, pessoa }: Props) {
  const nome = d.installment ? `${d.name} · ${d.installment.n}/${d.installment.of}` : d.name
  return (
    <div className="linha-despesa">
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
          {ESTADO[d.status]} · {d.overdue ? 'venceu' : 'vence'} {dataCurta(d.date)}
        </span>
      </span>
      <span className="linha-despesa-valor">{formatarReais(d.effective_amount)}</span>
    </div>
  )
}
