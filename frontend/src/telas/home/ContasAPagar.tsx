import { CircleAlert } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { type Conta, type DespesaConta, type SaqueConta, contasAPagar } from '../../api/despesas'
import EstadoVazio from '../../componentes/EstadoVazio'
import LinhaDespesa from '../../componentes/LinhaDespesa'
import LinhaSaque from '../../componentes/LinhaSaque'
import Detalhe from '../despesa/Detalhe'
import Pagar from '../despesa/Pagar'
import Separar from '../despesa/Separar'
import FormSaque from '../saque/FormSaque'
import Restituir from '../saque/Restituir'
import RodapeContas from './RodapeContas'
import type { ResumoHome } from './resumo'

type Props = {
  mes: string
  eu: User
  users: User[]
  today?: string // AAAA-MM-DD do /api/me (o "Editar saque" precisa)
  pessoa?: User // de quem é a home (feature 12); sem ela, de quem está logado
  rodape?: ResumoHome | null // os totais do mês (o card os calcula do /api/month)
  versao: number // sobe quando um lançamento é salvo: recarrega
  onNovo: () => void
  onMudou?: () => void // uma ação na lista mudou o mês (o card do topo recarrega)
}

type Estado = { tipo: 'carregando' } | { tipo: 'erro' } | { tipo: 'pronto'; contas: Conta[]; categorias: Categoria[] }
type Lido = { tipo: 'erro' } | { tipo: 'pronto'; contas: Conta[]; categorias: Categoria[] }
// a folha aberta guarda a despesa (ou o saque) do momento em que abriu
// (e a categoria: uma recarga que falha não a tira do Detalhe aberto)
type Aberta =
  | { tipo: 'detalhe' | 'separar' | 'pagar'; despesa: DespesaConta; categoria?: Categoria }
  | { tipo: 'restituir' | 'saque'; saque: SaqueConta; categoria?: Categoria }

async function buscar(mes: string, user?: string): Promise<Lido> {
  const [contas, categorias] = await Promise.all([contasAPagar(mes, user), listarCategorias()])
  if (!contas) return { tipo: 'erro' }
  return { tipo: 'pronto', contas, categorias: categorias ?? [] }
}

// "Contas a pagar · N" da Home (04-telas.md, Main): as despesas não pagas
// da pessoa efetiva, na ordem da API (atrasadas primeiro), e depois os saques
// pendentes dela (feature 11).
export default function ContasAPagar({ mes, eu, users, today = '', pessoa = eu, rodape, versao, onNovo, onMudou }: Props) {
  const [tentativa, setTentativa] = useState(0)
  const [aberta, setAberta] = useState<Aberta | null>(null)
  // a leitura guarda de qual pedido veio: pedido novo (mês, versão ou
  // tentativa) mostra o carregando até a resposta dele chegar. Recarga do
  // mesmo mês (depois de separar, pagar ou desfazer) mantém a lista na tela.
  const outra = pessoa.id === eu.id ? undefined : pessoa.id
  // a lista é do mês e da pessoa: trocar de home mostra o carregando, não a lista da outra
  const chaveLista = `${mes}|${pessoa.id}`
  const pedido = `${chaveLista}|${versao}|${tentativa}`
  const [lido, setLido] = useState<{
    pedido: string
    mes: string
    valor: Lido
  } | null>(null)
  const estado: Estado = lido?.pedido === pedido ? lido.valor : lido?.mes === chaveLista && lido.valor.tipo === 'pronto' ? lido.valor : { tipo: 'carregando' }

  useEffect(() => {
    let ativo = true
    void buscar(mes, outra).then((valor) => {
      if (ativo) setLido({ pedido, mes: chaveLista, valor })
    })
    return () => {
      ativo = false
    }
  }, [mes, outra, chaveLista, pedido])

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
      {aberta.tipo === 'restituir' && (
        <Restituir
          saque={aberta.saque}
          categoria={aberta.categoria}
          onFeito={() => concluir(aberta)}
          onFechar={() => setAberta(null)}
          onDesatualizada={mudou}
        />
      )}
      {aberta.tipo === 'saque' && (
        <FormSaque
          eu={eu}
          users={users}
          today={today}
          saque={aberta.saque}
          onSalvo={() => concluir(aberta)}
          onMudou={mudou}
          onExcluido={() => concluir(aberta)}
          onFechar={() => setAberta(null)}
          onDesatualizada={mudou}
        />
      )}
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
    if (estado.contas.length === 0) {
      // tudo pago: o vazio e, embaixo, quanto já foi pago
      return (
        <>
          <EstadoVazio mes={mes} onNovo={onNovo} />
          {rodape && rodape.aPagar > 0 && (
            <div className="contas-a-pagar">
              <div className="cartao-contas">
                <RodapeContas resumo={rodape} />
              </div>
            </div>
          )}
        </>
      )
    }
    return lista(estado.contas)
  }

  function lista(contas: Conta[]) {
    // saque nunca atrasa
    const atrasadas = contas.filter((c) => c.kind === 'expense' && c.expense.overdue).length
    const usuario = (id: string) => users.find((u) => u.id === id)
    return (
      <section className="contas-a-pagar" aria-labelledby="contas-titulo">
        <header className="secao-cabecalho">
          <h2 id="contas-titulo" className="secao-titulo">
            Contas a pagar <span className="secao-contagem">· {contas.length}</span>
          </h2>
          {atrasadas > 0 && (
            <span className="aviso-atrasadas">
              <CircleAlert size={18} aria-hidden="true" />
              {atrasadas === 1 ? '1 atrasada' : `${atrasadas} atrasadas`}
            </span>
          )}
        </header>
        <div className="cartao-contas">
          <ul className="lista-contas" aria-label="Contas a pagar">
            {contas.map((c) =>
              c.kind === 'expense' ? (
                <li key={c.expense.id}>
                  <LinhaDespesa
                    despesa={c.expense}
                    categoria={categoria(c.expense.category_id)}
                    pessoa={usuario(c.expense.effective_user_id)}
                    onAbrir={() => setAberta({ tipo: 'detalhe', despesa: c.expense, categoria: categoria(c.expense.category_id) })}
                    onAcao={() =>
                      setAberta({
                        tipo: c.expense.status === 'reserved' ? 'pagar' : 'separar',
                        despesa: c.expense,
                      })
                    }
                  />
                </li>
              ) : (
                <li key={`saque:${c.withdrawal.id}`}>
                  <LinhaSaque
                    saque={c.withdrawal}
                    soLeitura={c.withdrawal.responsible_user_id !== eu.id}
                    categoria={categoria(c.withdrawal.category_id)}
                    pessoa={usuario(c.withdrawal.responsible_user_id)}
                    onAbrir={() => setAberta({ tipo: 'saque', saque: c.withdrawal })}
                    onRestituir={() => setAberta({ tipo: 'restituir', saque: c.withdrawal, categoria: categoria(c.withdrawal.category_id) })}
                  />
                </li>
              ),
            )}
          </ul>
          {rodape && rodape.aPagar > 0 && <RodapeContas resumo={rodape} />}
        </div>
      </section>
    )
  }
}
