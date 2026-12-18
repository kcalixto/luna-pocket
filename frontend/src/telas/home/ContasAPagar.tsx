import { CircleAlert } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { type DespesaConta, contasAPagar } from '../../api/despesas'
import EstadoVazio from '../../componentes/EstadoVazio'
import LinhaDespesa from '../../componentes/LinhaDespesa'
import Detalhe from '../despesa/Detalhe'
import Pagar from '../despesa/Pagar'
import Separar from '../despesa/Separar'

type Props = {
  mes: string
  eu: User
  users: User[]
  versao: number // sobe quando um lançamento é salvo: recarrega
  onNovo: () => void
  onMudou?: () => void // uma ação na lista mudou o mês (o card do topo recarrega)
}

type Estado = { tipo: 'carregando' } | { tipo: 'erro' } | { tipo: 'pronto'; despesas: DespesaConta[]; categorias: Categoria[] }
type Lido = { tipo: 'erro' } | { tipo: 'pronto'; despesas: DespesaConta[]; categorias: Categoria[] }
// a folha aberta guarda a despesa do momento em que abriu
// (e a categoria: uma recarga que falha não a tira do Detalhe aberto)
type Aberta = { tipo: 'detalhe' | 'separar' | 'pagar'; despesa: DespesaConta; categoria?: Categoria }

async function buscar(mes: string): Promise<Lido> {
  const [contas, categorias] = await Promise.all([contasAPagar(mes), listarCategorias()])
  if (!contas) return { tipo: 'erro' }
  // os saques pendentes entram na lista na feature 11
  const despesas = contas.flatMap((c) => (c.kind === 'expense' ? [c.expense] : []))
  return { tipo: 'pronto', despesas, categorias: categorias ?? [] }
}

// "Contas a pagar · N" da Home (04-telas.md, Main): as despesas não pagas
// da pessoa efetiva, na ordem da API (atrasadas primeiro).
export default function ContasAPagar({ mes, eu, users, versao, onNovo, onMudou }: Props) {
  const [tentativa, setTentativa] = useState(0)
  const [aberta, setAberta] = useState<Aberta | null>(null)
  // a leitura guarda de qual pedido veio: pedido novo (mês, versão ou
  // tentativa) mostra o carregando até a resposta dele chegar. Recarga do
  // mesmo mês (depois de separar, pagar ou desfazer) mantém a lista na tela.
  const pedido = `${mes}|${versao}|${tentativa}`
  const [lido, setLido] = useState<{
    pedido: string
    mes: string
    valor: Lido
  } | null>(null)
  const estado: Estado = lido?.pedido === pedido ? lido.valor : lido?.mes === mes && lido.valor.tipo === 'pronto' ? lido.valor : { tipo: 'carregando' }

  useEffect(() => {
    let ativo = true
    void buscar(mes).then((valor) => {
      if (ativo) setLido({ pedido, mes, valor })
    })
    return () => {
      ativo = false
    }
  }, [mes, pedido])

  const tentarDeNovo = useCallback(() => setTentativa((n) => n + 1), [])
  // depois de uma ação (ou de um 409/404 dela): a lista e quem está em volta recarregam
  const mudou = () => {
    tentarDeNovo()
    onMudou?.()
  }
  const categorias = estado.tipo === 'pronto' ? estado.categorias : []
  const categoria = (id: string) => categorias.find((c) => c.id === id)
  // a resposta de uma folha só fecha a folha se ela ainda for a aberta (com
  // rede lenta, outra pode ter sido aberta no meio)
  const concluir = (feita: Aberta) => {
    setAberta((a) => (a === feita ? null : a))
    mudou()
  }

  // as folhas ficam fora dos ramos de carregando/erro: a recarga não as fecha
  const folha = aberta && (
    <>
      {aberta.tipo === 'detalhe' && (
        <Detalhe
          despesa={aberta.despesa}
          categoria={aberta.categoria}
          eu={eu}
          users={users}
          onMudou={mudou}
          onExcluida={() => concluir(aberta)}
          onFechar={() => setAberta(null)}
        />
      )}
      {aberta.tipo === 'separar' && (
        <Separar despesa={aberta.despesa} eu={eu} users={users} onFeito={() => concluir(aberta)} onFechar={() => setAberta(null)} onDesatualizada={mudou} />
      )}
      {aberta.tipo === 'pagar' && <Pagar despesa={aberta.despesa} onFeito={() => concluir(aberta)} onFechar={() => setAberta(null)} onDesatualizada={mudou} />}
    </>
  )

  // a folha fica sempre na mesma posição (o 2º filho do fragmento): a lista
  // pode trocar de ramo (ficar vazia) sem remontar o Detalhe aberto
  return (
    <>
      {conteudo()}
      {folha}
    </>
  )

  function conteudo() {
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
    return lista(estado.despesas)
  }

  function lista(despesas: DespesaConta[]) {
    const atrasadas = despesas.filter((d) => d.overdue).length
    const pessoa = (id: string) => users.find((u) => u.id === id)
    return (
      <section className="contas-a-pagar" aria-labelledby="contas-titulo">
        <header className="secao-cabecalho">
          <h2 id="contas-titulo" className="secao-titulo">
            Contas a pagar <span className="secao-contagem">· {despesas.length}</span>
          </h2>
          {atrasadas > 0 && (
            <span className="aviso-atrasadas">
              <CircleAlert size={18} aria-hidden="true" />
              {atrasadas === 1 ? '1 atrasada' : `${atrasadas} atrasadas`}
            </span>
          )}
        </header>
        <ul className="lista-contas" aria-label="Contas a pagar">
          {despesas.map((d) => (
            <li key={d.id}>
              <LinhaDespesa
                despesa={d}
                categoria={categoria(d.category_id)}
                pessoa={pessoa(d.effective_user_id)}
                onAbrir={() => setAberta({ tipo: 'detalhe', despesa: d, categoria: categoria(d.category_id) })}
                onAcao={() =>
                  setAberta({
                    tipo: d.status === 'reserved' ? 'pagar' : 'separar',
                    despesa: d,
                  })
                }
              />
            </li>
          ))}
        </ul>
      </section>
    )
  }
}
