import { ArrowUpRight } from 'lucide-react'
import type { User } from '../api/auth'
import type { Categoria } from '../api/categorias'
import type { Receita } from '../api/receitas'
import { formatarReais } from '../dinheiro'
import Avatar from './Avatar'
import Ladrilho from './Ladrilho'

type Props = {
  receita: Receita
  categoria?: Categoria
  pessoa?: User // quem recebe (o responsável)
  onAbrir: () => void // o "Editar receita"
}

const FREQUENCIA = { single: 'Única', fixed: 'Fixa', installment: 'Parcela' } as const

function meta(r: Receita): string {
  return `Receita · ${r.installment ? `Parcela ${r.installment.n}/${r.installment.of}` : FREQUENCIA[r.frequency]}`
}

// Linha de receita (Receitas.png): ladrilho com o selo de quem recebe, nome,
// "Receita · Única" (ou a parcela) e o valor com +. A linha inteira abre o
// "Editar receita". Na folha "A receber" e na folha da categoria (feature 21).
export default function LinhaReceita({ receita: r, categoria, pessoa, onAbrir }: Props) {
  const valor = `+${formatarReais(r.amount)}`
  return (
    <button type="button" className="linha-receita" aria-label={`${r.name}: ${meta(r)}, ${valor}`} onClick={onAbrir}>
      <span className="ladrilho-com-selo">
        <Ladrilho cor={categoria?.color ?? '#8790AD'} icone={categoria?.icon ?? 'ellipsis'} />
        {pessoa && <Avatar nome={pessoa.name} cor={pessoa.color} tamanho={20} rotulo={`Receita de ${pessoa.name}`} className="selo-avatar" />}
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
  )
}
