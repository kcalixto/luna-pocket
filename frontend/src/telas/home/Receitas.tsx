import { ArrowUpRight, Plus } from 'lucide-react'
import { useState } from 'react'
import type { User } from '../../api/auth'
import type { Categoria } from '../../api/categorias'
import type { Receita } from '../../api/receitas'
import Avatar from '../../componentes/Avatar'
import Folha from '../../componentes/Folha'
import Ladrilho from '../../componentes/Ladrilho'
import { formatarReais } from '../../dinheiro'
import { nomeMes, rotuloMes } from '../../mes'
import ExcluirLancamento from '../despesa/ExcluirLancamento'
import FormDespesa from '../despesa/FormDespesa'
import { comSinal } from './sinal'

type Props = {
  mes: string
  pessoa: User // de quem é a home
  users: User[]
  today: string
  receitas: Receita[] // as da pessoa no mês
  categorias: Categoria[]
  aPagar: number
  falhou?: boolean // a última recarga falhou: os números podem estar velhos
  onMudou: () => void // uma receita foi lançada, editada ou excluída: recarrega (também o "Tentar de novo")
  onFechar: () => void
}

const FREQUENCIA = { single: 'Única', fixed: 'Fixa', installment: 'Parcela' } as const

function meta(r: Receita): string {
  return `Receita · ${r.installment ? `Parcela ${r.installment.n}/${r.installment.of}` : FREQUENCIA[r.frequency]}`
}

// Folha "A receber" (04-telas.md, Receitas.png): o total da pessoa no mês, a
// lista das receitas, a conta da sobra e "Nova receita". Tocar numa receita
// abre "Editar receita" direto, com a lixeira (decisão do dono, feature 10).
export default function Receitas({ mes, pessoa, users, today, receitas, categorias, aPagar, falhou = false, onMudou, onFechar }: Props) {
  const [nova, setNova] = useState(false)
  const [editando, setEditando] = useState<Receita | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const total = receitas.reduce((s, r) => s + r.amount, 0)
  const categoria = (id: string) => categorias.find((c) => c.id === id)
  const nome = (id: string) => users.find((u) => u.id === id)

  return (
    <Folha titulo="A receber" subtitulo={`${rotuloMes(mes)} · ${pessoa.name}`} onFechar={onFechar}>
      <div className="folha-receitas">
        <strong className="total-receber" data-testid="total-receber">
          {formatarReais(total)}
        </strong>
        <p className="nota-receitas">Referência da renda do mês. Receitas não mexem no saldo.</p>
        {falhou && (
          <div className="aviso-erro" role="alert">
            <p>Não deu para carregar as receitas.</p>
            <button type="button" className="botao-contorno" onClick={onMudou}>
              Tentar de novo
            </button>
          </div>
        )}

        {receitas.length === 0 ? (
          <p className="receitas-vazio">Nenhuma receita em {nomeMes(mes)}.</p>
        ) : (
          <ul className="lista-contas" aria-label="Receitas">
            {receitas.map((r) => {
              const cat = categoria(r.category_id)
              const dono = nome(r.responsible_user_id)
              const valor = `+${formatarReais(r.amount)}`
              return (
                <li key={r.id}>
                  <button type="button" className="linha-receita" aria-label={`${r.name}: ${meta(r)}, ${valor}`} onClick={() => setEditando(r)}>
                    <span className="ladrilho-com-selo">
                      <Ladrilho cor={cat?.color ?? '#8790AD'} icone={cat?.icon ?? 'ellipsis'} />
                      {dono && <Avatar nome={dono.name} cor={dono.color} tamanho={20} rotulo={`Receita de ${dono.name}`} className="selo-avatar" />}
                    </span>
                    <span className="linha-despesa-texto">
                      <strong className="linha-despesa-nome">{r.name}</strong>
                      <span className="linha-despesa-meta">
                        <ArrowUpRight size={16} className="seta-receita" aria-hidden="true" />
                        {meta(r)}
                      </span>
                    </span>
                    <span className="linha-receita-valor">{valor}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <dl className="conta-sobra" data-testid="conta-sobra">
          <div>
            <dt>A receber</dt>
            <dd className="resumo-a-receber">{formatarReais(total)}</dd>
          </div>
          <div>
            <dt>A pagar</dt>
            <dd className="resumo-a-pagar">{comSinal(-aPagar)}</dd>
          </div>
          <div className="conta-sobra-total">
            <dt>Sobra do mês</dt>
            <dd>{comSinal(total - aPagar)}</dd>
          </div>
        </dl>

        <button type="button" className="botao-secundario botao-com-icone" onClick={() => setNova(true)}>
          <Plus size={20} aria-hidden="true" />
          Nova receita
        </button>
      </div>

      {nova && (
        <FormDespesa
          tipo="receita"
          eu={pessoa}
          users={users}
          today={today}
          onSalvo={() => {
            setNova(false)
            onMudou()
          }}
          onFechar={() => setNova(false)}
        />
      )}
      {editando && (
        <FormDespesa
          key={editando.id}
          tipo="receita"
          eu={pessoa}
          users={users}
          today={today}
          despesa={editando}
          onSalvo={() => {
            setEditando(null)
            onMudou()
          }}
          onExcluir={() => setExcluindo(true)}
          onDesatualizada={onMudou}
          onFechar={() => setEditando(null)}
        />
      )}
      {editando && excluindo && (
        <ExcluirLancamento
          tipo="receita"
          lancamento={editando}
          onExcluida={() => {
            setExcluindo(false)
            setEditando(null)
            onMudou()
          }}
          onDesatualizada={onMudou}
          onFechar={() => setExcluindo(false)}
        />
      )}
    </Folha>
  )
}
