import { CircleAlert } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { type DespesaConta, contasAPagar } from '../../api/despesas'
import EstadoVazio from '../../componentes/EstadoVazio'
import LinhaDespesa from '../../componentes/LinhaDespesa'

type Props = {
  mes: string
  users: User[]
  versao: number // sobe quando um lançamento é salvo: recarrega
  onNovo: () => void
}

type Estado = { tipo: 'carregando' } | { tipo: 'erro' } | { tipo: 'pronto'; despesas: DespesaConta[]; categorias: Categoria[] }
type Lido = { tipo: 'erro' } | { tipo: 'pronto'; despesas: DespesaConta[]; categorias: Categoria[] }

async function buscar(mes: string): Promise<Lido> {
  const [contas, categorias] = await Promise.all([contasAPagar(mes), listarCategorias()])
  if (!contas) return { tipo: 'erro' }
  // os saques pendentes entram na lista na feature 11
  const despesas = contas.flatMap((c) => (c.kind === 'expense' ? [c.expense] : []))
  return { tipo: 'pronto', despesas, categorias: categorias ?? [] }
}

// "Contas a pagar · N" da Home (04-telas.md, Main): as despesas não pagas
// da pessoa efetiva, na ordem da API (atrasadas primeiro).
export default function ContasAPagar({ mes, users, versao, onNovo }: Props) {
  const [tentativa, setTentativa] = useState(0)
  // a leitura guarda de qual pedido veio: pedido novo (mês, versão ou
  // tentativa) mostra o carregando até a resposta dele chegar
  const pedido = `${mes}|${versao}|${tentativa}`
  const [lido, setLido] = useState<{ pedido: string; valor: Lido } | null>(null)
  const estado: Estado = lido?.pedido === pedido ? lido.valor : { tipo: 'carregando' }

  useEffect(() => {
    let ativo = true
    void buscar(mes).then((valor) => {
      if (ativo) setLido({ pedido, valor })
    })
    return () => {
      ativo = false
    }
  }, [mes, pedido])

  const tentarDeNovo = useCallback(() => setTentativa((n) => n + 1), [])

  if (estado.tipo === 'carregando') {
    return (
      <output className="esqueletos" aria-label="Carregando">
        <span className="esqueleto esqueleto-lista" />
      </output>
    )
  }
  if (estado.tipo === 'erro') {
    return (
      <div className="aviso-erro" role="alert">
        <p>Não deu para carregar as contas.</p>
        <button type="button" className="botao-contorno" onClick={tentarDeNovo}>
          Tentar de novo
        </button>
      </div>
    )
  }
  if (estado.despesas.length === 0) return <EstadoVazio mes={mes} onNovo={onNovo} />

  const atrasadas = estado.despesas.filter((d) => d.overdue).length
  const categoria = (id: string) => estado.categorias.find((c) => c.id === id)
  const pessoa = (id: string) => users.find((u) => u.id === id)
  return (
    <section className="contas-a-pagar" aria-labelledby="contas-titulo">
      <header className="secao-cabecalho">
        <h2 id="contas-titulo" className="secao-titulo">
          Contas a pagar <span className="secao-contagem">· {estado.despesas.length}</span>
        </h2>
        {atrasadas > 0 && (
          <span className="aviso-atrasadas">
            <CircleAlert size={18} aria-hidden="true" />
            {atrasadas === 1 ? '1 atrasada' : `${atrasadas} atrasadas`}
          </span>
        )}
      </header>
      <ul className="lista-contas" aria-label="Contas a pagar">
        {estado.despesas.map((d) => (
          <li key={d.id}>
            <LinhaDespesa despesa={d} categoria={categoria(d.category_id)} pessoa={pessoa(d.effective_user_id)} />
          </li>
        ))}
      </ul>
    </section>
  )
}
