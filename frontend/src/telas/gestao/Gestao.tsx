import { History, PiggyBank } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { type Conta, type DespesaConta, type SaqueConta, contasAPagar } from '../../api/despesas'
import { type Mes, lerMes } from '../../api/mes'
import Avatar from '../../componentes/Avatar'
import LinhaDespesa from '../../componentes/LinhaDespesa'
import LinhaSaque from '../../componentes/LinhaSaque'
import MarcadorEstado from '../../componentes/MarcadorEstado'
import { formatarReais } from '../../dinheiro'
import FolhaConta, { type Aberta } from '../home/FolhaConta'
import CardSaldo from './CardSaldo'
import RodapeContas from '../home/RodapeContas'
import Recolhivel from './Recolhivel'
import TotaisMes from './TotaisMes'
import { pagasDoMes, restituidosDoMes, semDevolucaoDoMes, totaisGestao } from './totais'

type Props = {
  mes: string
  eu: User
  users: User[]
  today: string
  versao: number // sobe quando um lançamento é salvo: recarrega
  onMudou?: () => void // uma ação mudou o saldo (a pílula da Home relê)
}

type Pronto = { tipo: 'pronto'; dados: Mes; contas: Conta[]; categorias: Categoria[] }
type Lido = { tipo: 'erro' } | Pronto

async function buscar(mes: string): Promise<Lido> {
  const [dados, contas, categorias] = await Promise.all([lerMes(mes), contasAPagar(mes, 'all'), listarCategorias()])
  if (!dados || !contas) return { tipo: 'erro' }
  return { tipo: 'pronto', dados, contas, categorias: categorias ?? [] }
}

// A aba Gestão (Gestao.png, feature 13): o saldo e de onde ele vem, os totais
// do mês e as listas dos dois (a regra da Home, D3), com as mesmas ações.
export default function Gestao({ mes, eu, users, today, versao, onMudou }: Props) {
  const [tentativa, setTentativa] = useState(0)
  const [aberta, setAberta] = useState<Aberta | null>(null)
  // pedido novo mostra o carregando; recarga do mesmo mês (depois de uma
  // ação) mantém a tela até a resposta chegar
  const pedido = `${mes}|${versao}|${tentativa}`
  const [lido, setLido] = useState<{ pedido: string; mes: string; valor: Lido } | null>(null)
  const estado = lido?.pedido === pedido ? lido.valor : lido?.mes === mes && lido.valor.tipo === 'pronto' ? lido.valor : null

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
  const mudou = () => {
    tentarDeNovo()
    onMudou?.()
  }
  const concluir = (feita: Aberta) => {
    setAberta((a) => (a === feita ? null : a))
    mudou()
  }

  // a folha fica fora dos ramos de carregando/erro: a recarga não a fecha
  return (
    <>
      {conteudo()}
      {aberta && (
        <FolhaConta aberta={aberta} eu={eu} users={users} today={today} onFechar={() => setAberta(null)} onConcluida={() => concluir(aberta)} onMudou={mudou} />
      )}
    </>
  )

  function conteudo() {
    if (estado === null) {
      return (
        <output className="esqueletos" aria-label="Carregando">
          <span className="esqueleto esqueleto-cartao" />
          <span className="esqueleto esqueleto-lista" />
        </output>
      )
    }
    if (estado.tipo === 'erro') {
      return (
        <div className="aviso-erro" role="alert">
          <p>Não deu para carregar a Gestão.</p>
          <button type="button" className="botao-contorno" onClick={tentarDeNovo}>
            Tentar de novo
          </button>
        </div>
      )
    }
    return pronto(estado)
  }

  function pronto({ dados, contas, categorias }: Pronto) {
    const categoria = (id: string) => categorias.find((c) => c.id === id)
    const usuario = (id: string) => users.find((u) => u.id === id)
    const despesas = contas.flatMap((c) => (c.kind === 'expense' ? [c.expense] : []))
    const saques = contas.flatMap((c) => (c.kind === 'withdrawal' ? [c.withdrawal] : []))
    const pagas = pagasDoMes(dados)
    const totais = totaisGestao(dados)
    const restituidos = restituidosDoMes(dados)
    const semDevolucao = semDevolucaoDoMes(dados)

    const linhaDespesa = (d: DespesaConta) => (
      <li key={d.id}>
        <LinhaDespesa
          despesa={d}
          categoria={categoria(d.category_id)}
          pessoa={usuario(d.effective_user_id)}
          onAbrir={() => setAberta({ tipo: 'detalhe', despesa: d, categoria: categoria(d.category_id) })}
          onAcao={() => setAberta({ tipo: d.status === 'reserved' ? 'pagar' : 'separar', despesa: d })}
        />
      </li>
    )
    const linhaSaque = (s: SaqueConta) => (
      <li key={`saque:${s.id}`}>
        <LinhaSaque
          saque={s}
          soLeitura={s.responsible_user_id !== eu.id}
          categoria={categoria(s.category_id)}
          pessoa={usuario(s.responsible_user_id)}
          onAbrir={() => setAberta({ tipo: 'saque', saque: s })}
          onRestituir={() => setAberta({ tipo: 'restituir', saque: s, categoria: categoria(s.category_id) })}
        />
      </li>
    )
    // os avatares de quem conta (sem repetir), na ordem dos usuários
    const avatares = (ids: string[]) => (
      <span className="avatares-sobrepostos avatares-pequenos" aria-hidden="true">
        {users
          .filter((u) => ids.includes(u.id))
          .map((u) => (
            <Avatar key={u.id} nome={u.name} cor={u.color} tamanho={24} decorativo />
          ))}
      </span>
    )

    return (
      <div className="gestao">
        <CardSaldo saldo={dados.saldo} users={users} />
        <Link to="/gestao/historico" className="botao-contorno botao-historico">
          <History size={20} aria-hidden="true" />
          Histórico
        </Link>
        <TotaisMes totais={totais} users={users} />

        <section className="secao-gestao" aria-labelledby="gestao-despesas">
          <header className="secao-cabecalho">
            <h2 id="gestao-despesas" className="secao-titulo">
              Despesas em aberto <span className="secao-contagem">· {despesas.length}</span>
            </h2>
            <span className="secao-nota">dos dois</span>
          </header>
          {despesas.length === 0 && pagas.length === 0 ? (
            <p className="lista-vazia">Nenhuma despesa em aberto.</p>
          ) : (
            <div className="cartao-contas">
              {despesas.length > 0 && (
                <ul className="lista-contas" aria-label="Despesas em aberto">
                  {despesas.map(linhaDespesa)}
                </ul>
              )}
              {pagas.length > 0 && (
                <Recolhivel
                  rotuloLista="Pagas este mês"
                  resumo={
                    <>
                      <span className="recolhivel-marcador" aria-hidden="true">
                        <MarcadorEstado estado="paid" />
                      </span>
                      <span className="recolhivel-texto">{pagas.length === 1 ? '1 paga este mês' : `${pagas.length} pagas este mês`}</span>
                      {avatares(pagas.map((d) => d.effective_user_id))}
                      <strong className="recolhivel-valor">{formatarReais(pagas.reduce((s, d) => s + d.effective_amount, 0))}</strong>
                    </>
                  }
                >
                  {pagas.map(linhaDespesa)}
                </Recolhivel>
              )}
              {totais.despesas > 0 && (
                <RodapeContas resumo={{ separado: totais.separado, esperando: totais.esperando, pago: totais.pagas }} rotulo="Despesas do mês por estado" />
              )}
            </div>
          )}
        </section>

        <section className="secao-gestao" aria-labelledby="gestao-saques">
          <header className="secao-cabecalho">
            <h2 id="gestao-saques" className="secao-titulo">
              Saques a restituir <span className="secao-contagem">· {saques.length}</span>
            </h2>
          </header>
          {saques.length === 0 && restituidos.length === 0 && semDevolucao.length === 0 ? (
            <p className="lista-vazia">Nenhum saque a restituir.</p>
          ) : (
            <div className="cartao-contas">
              {saques.length > 0 && (
                <ul className="lista-contas" aria-label="Saques a restituir">
                  {saques.map(linhaSaque)}
                </ul>
              )}
              {restituidos.length > 0 && (
                <Recolhivel
                  rotuloLista="Restituídos este mês"
                  resumo={
                    <>
                      <span className="recolhivel-marcador" aria-hidden="true">
                        <MarcadorEstado estado="paid" />
                      </span>
                      <span className="recolhivel-texto">
                        {restituidos.length === 1 ? '1 restituído este mês' : `${restituidos.length} restituídos este mês`}
                      </span>
                      {avatares(restituidos.map((s) => s.responsible_user_id))}
                      <strong className="recolhivel-valor">{formatarReais(restituidos.reduce((s, x) => s + x.amount, 0))}</strong>
                    </>
                  }
                >
                  {restituidos.map(linhaSaque)}
                </Recolhivel>
              )}
              {semDevolucao.length > 0 && (
                <Recolhivel
                  rotuloLista="Sem devolução este mês"
                  resumo={
                    <>
                      <span className="recolhivel-marcador" aria-hidden="true">
                        <PiggyBank size={20} />
                      </span>
                      <span className="recolhivel-texto">{`${semDevolucao.length} sem devolução este mês`}</span>
                      {avatares(semDevolucao.map((s) => s.responsible_user_id))}
                      <strong className="recolhivel-valor">{formatarReais(semDevolucao.reduce((s, x) => s + x.amount, 0))}</strong>
                    </>
                  }
                >
                  {semDevolucao.map(linhaSaque)}
                </Recolhivel>
              )}
            </div>
          )}
        </section>
      </div>
    )
  }
}
