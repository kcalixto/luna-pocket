import { ArrowLeft } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import type { SaqueConta } from '../../api/despesas'
import { type ItemHistorico, type PaginaHistorico, type TipoTransacao, lerHistorico } from '../../api/historico'
import BarraSuperior from '../../componentes/BarraSuperior'
import ChipFiltro from '../graficos/ChipFiltro'
import FolhaFiltro, { type Opcao } from '../graficos/FolhaFiltro'
import FolhaConta, { type Aberta } from '../home/FolhaConta'
import SaqueSoLeitura from '../saque/SaqueSoLeitura'
import { agrupar } from './agrupar'
import LinhaHistorico from './LinhaHistorico'

type Props = {
  eu: User
  users: User[]
  today: string
  versao: number // sobe quando um lançamento é salvo: recarrega
  onMudou?: () => void // uma ação mudou o saldo (a pílula da Home relê)
}

type Filtro = { tipo: TipoTransacao | ''; pessoa: string }
type Lista = PaginaHistorico & { categorias: Categoria[] }
type Lido = { tipo: 'erro' } | ({ tipo: 'pronto' } & Lista)
// a folha aberta: as das linhas de conta, ou o saque da outra pessoa só leitura
type Folha = Aberta | { tipo: 'so-leitura'; saque: SaqueConta; categoria?: Categoria }

const TIPOS: Opcao[] = [
  { valor: '', nome: 'Todos' },
  { valor: 'reservation', nome: 'Separação' },
  { valor: 'payment', nome: 'Pagamento' },
  { valor: 'withdrawal', nome: 'Saque' },
  { valor: 'repayment', nome: 'Restituição' },
  { valor: 'reversal', nome: 'Estorno' },
]

async function buscar(f: Filtro): Promise<Lido> {
  const [p, categorias] = await Promise.all([lerHistorico(f), listarCategorias()])
  if (!p) return { tipo: 'erro' }
  return { tipo: 'pronto', ...p, categorias: categorias ?? [] }
}

// O histórico de transações (feature 18): todas, da mais recente para a mais
// antiga, agrupadas por mês e dia, com os filtros Tipo e Pessoa. A próxima
// página vem ao chegar no fim (ou pelo "Carregar mais"). Tocar abre o
// lançamento: as mesmas folhas da Gestão, ou o saque da outra pessoa só leitura.
export default function Historico({ eu, users, today, versao, onMudou }: Props) {
  const [filtro, setFiltro] = useState<Filtro>({ tipo: '', pessoa: '' })
  const [escolhendo, setEscolhendo] = useState<'tipo' | 'pessoa' | null>(null)
  const [tentativa, setTentativa] = useState(0)
  const [folha, setFolha] = useState<Folha | null>(null)
  // filtro novo mostra o carregando; recarga do mesmo filtro (depois de uma
  // ação) mantém a lista até a resposta chegar
  const base = `${filtro.tipo}|${filtro.pessoa}`
  const pedido = `${base}|${versao}|${tentativa}`
  const [lido, setLido] = useState<{ pedido: string; base: string; valor: Lido } | null>(null)
  const estado = lido?.pedido === pedido ? lido.valor : lido?.base === base && lido.valor.tipo === 'pronto' ? lido.valor : null
  const [mais, setMais] = useState<'parado' | 'carregando' | 'erro'>('parado')
  const lidoAtual = useRef(lido)
  useEffect(() => {
    lidoAtual.current = lido
  })

  useEffect(() => {
    let ativo = true
    void buscar(filtro).then((valor) => {
      if (ativo) {
        setLido({ pedido, base, valor })
        setMais('parado')
      }
    })
    return () => {
      ativo = false
    }
  }, [filtro, pedido, base])

  const carregarMais = useCallback(async () => {
    if (lido?.valor.tipo !== 'pronto' || !lido.valor.proximo || mais === 'carregando') return
    const atual = lido
    const anterior = atual.valor as Lido & { tipo: 'pronto' }
    setMais('carregando')
    const p = await lerHistorico({ ...filtro, cursor: anterior.proximo })
    if (!p) {
      // a lista pode ter recarregado (ação, filtro) enquanto esta página vinha:
      // o erro é da lista antiga, não da que está na tela
      if (lidoAtual.current === atual) setMais('erro')
      return
    }
    setLido((l) =>
      l === atual
        ? {
            ...atual,
            valor: {
              ...anterior,
              itens: [...anterior.itens, ...p.itens],
              despesas: { ...anterior.despesas, ...p.despesas },
              saques: { ...anterior.saques, ...p.saques },
              proximo: p.proximo,
            },
          }
        : l,
    )
    setMais('parado')
  }, [lido, mais, filtro])

  // a próxima página vem sozinha quando o fim da lista aparece na tela
  const fim = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const alvo = fim.current
    if (!alvo || typeof IntersectionObserver === 'undefined' || mais !== 'parado') return
    const obs = new IntersectionObserver((entradas) => {
      if (entradas.some((e) => e.isIntersecting)) void carregarMais()
    })
    obs.observe(alvo)
    return () => obs.disconnect()
  }, [carregarMais, mais])

  const tentarDeNovo = useCallback(() => setTentativa((n) => n + 1), [])
  const mudou = () => {
    tentarDeNovo()
    onMudou?.()
  }
  const concluir = (feita: Folha) => {
    setFolha((f) => (f === feita ? null : f))
    mudou()
  }

  const nomePessoa = (id: string) => users.find((u) => u.id === id)?.name ?? 'Todos'
  const pessoas: Opcao[] = [{ valor: '', nome: 'Todos' }, ...users.map((u) => ({ valor: u.id, nome: u.name }))]

  return (
    <>
      <BarraSuperior titulo="Histórico" />
      <div className="historico">
        <Link to="/gestao" className="voltar" aria-label="Voltar para a Gestão">
          <ArrowLeft size={20} aria-hidden="true" />
          Gestão
        </Link>
        <div className="chips-filtro">
          <ChipFiltro rotulo="Tipo" valor={TIPOS.find((t) => t.valor === filtro.tipo)!.nome} ativo={filtro.tipo !== ''} onAbrir={() => setEscolhendo('tipo')} />
          <ChipFiltro
            rotulo="Pessoa"
            valor={filtro.pessoa ? nomePessoa(filtro.pessoa) : 'Todos'}
            ativo={filtro.pessoa !== ''}
            onAbrir={() => setEscolhendo('pessoa')}
          />
        </div>
        {conteudo()}
      </div>
      {escolhendo && (
        <FolhaFiltro
          titulo={escolhendo === 'tipo' ? 'Tipo' : 'Pessoa'}
          opcoes={escolhendo === 'tipo' ? TIPOS : pessoas}
          atual={escolhendo === 'tipo' ? filtro.tipo : filtro.pessoa}
          onEscolher={(v) => {
            setFiltro((f) => (escolhendo === 'tipo' ? { ...f, tipo: v as Filtro['tipo'] } : { ...f, pessoa: v }))
            setEscolhendo(null)
          }}
          onFechar={() => setEscolhendo(null)}
        />
      )}
      {folha?.tipo === 'so-leitura' && (
        <SaqueSoLeitura
          saque={folha.saque}
          categoria={folha.categoria}
          responsavel={users.find((u) => u.id === folha.saque.responsible_user_id)}
          onFechar={() => setFolha(null)}
        />
      )}
      {folha && folha.tipo !== 'so-leitura' && (
        <FolhaConta aberta={folha} eu={eu} users={users} today={today} onFechar={() => setFolha(null)} onConcluida={() => concluir(folha)} onMudou={mudou} />
      )}
    </>
  )

  function conteudo() {
    if (estado === null) {
      return (
        <output className="esqueletos" aria-label="Carregando">
          <span className="esqueleto esqueleto-lista" />
        </output>
      )
    }
    if (estado.tipo === 'erro') {
      return (
        <div className="aviso-erro" role="alert">
          <p>Não deu para carregar o histórico.</p>
          <button type="button" className="botao-contorno" onClick={tentarDeNovo}>
            Tentar de novo
          </button>
        </div>
      )
    }
    if (estado.itens.length === 0) {
      return <p className="lista-vazia">{filtro.tipo || filtro.pessoa ? 'Nenhuma transação com esses filtros.' : 'Nenhuma transação ainda.'}</p>
    }
    const categoria = (id: string) => estado.categorias.find((c) => c.id === id)
    // o lançamento da linha (o estorno abre o mesmo da original); excluído não abre
    const abrir = (i: ItemHistorico): (() => void) | undefined => {
      if (i.deleted) return undefined
      const cat = categoria(i.category_id)
      const despesa = i.expense_id ? estado.despesas[i.expense_id] : undefined
      if (despesa) return () => setFolha({ tipo: 'detalhe', despesa, categoria: cat })
      const saque = i.withdrawal_id ? estado.saques[i.withdrawal_id] : undefined
      if (!saque) return undefined
      if (saque.responsible_user_id === eu.id) return () => setFolha({ tipo: 'saque', saque })
      return () => setFolha({ tipo: 'so-leitura', saque, categoria: cat })
    }
    return (
      <>
        {agrupar(estado.itens, today).map((g) => (
          <section key={g.mes} className="historico-mes" aria-labelledby={`historico-${g.mes}`}>
            <h2 id={`historico-${g.mes}`} className="secao-titulo">
              {g.rotulo}
            </h2>
            {g.dias.map((d) => (
              <div key={d.data} className="historico-dia">
                <h3 className="historico-dia-titulo">{d.rotulo}</h3>
                <ul className="lista-contas cartao-contas">
                  {d.itens.map((i) => (
                    <li key={i.id}>
                      <LinhaHistorico item={i} categoria={categoria(i.category_id)} pessoa={users.find((u) => u.id === i.user_id)} onAbrir={abrir(i)} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))}
        {estado.proximo && (
          <button ref={fim} type="button" className="botao-contorno historico-mais" disabled={mais === 'carregando'} onClick={() => void carregarMais()}>
            {mais === 'erro' ? 'Tentar de novo' : 'Carregar mais'}
          </button>
        )}
      </>
    )
  }
}
