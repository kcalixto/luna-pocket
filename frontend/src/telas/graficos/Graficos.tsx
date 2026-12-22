import { useCallback, useEffect, useState } from 'react'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import type { SaqueConta } from '../../api/despesas'
import { type Mes, lerMes } from '../../api/mes'
import type { Receita } from '../../api/receitas'
import { nomeMes } from '../../mes'
import ExcluirLancamento from '../despesa/ExcluirLancamento'
import FormDespesa from '../despesa/FormDespesa'
import FolhaConta, { type Aberta } from '../home/FolhaConta'
import SaqueSoLeitura from '../saque/SaqueSoLeitura'
import Anel from './Anel'
import CadaSaque from './CadaSaque'
import ChipFiltro from './ChipFiltro'
import FolhaCategoria from './FolhaCategoria'
import FolhaFiltro, { type Opcao } from './FolhaFiltro'
import FolhaPeriodo from './FolhaPeriodo'
import Legenda from './Legenda'
import PctRenda from './PctRenda'
import { type Periodo, noPeriodo, rotuloPeriodo } from './periodo'
import {
  type EstadoSaque,
  type Fatia,
  type FiltroDespesas,
  type FiltroSaques,
  type Lancamento,
  type Recorte,
  type StatusDespesa,
  categoriasDoMes,
  lancamentosDaCategoria,
  porCategoriaDespesas,
  porCategoriaReceitas,
  porCategoriaSaques,
  saquesFiltrados,
} from './agrupar'

type Props = {
  mes: string
  eu: User
  users: User[]
  today: string // AAAA-MM-DD do /api/me (o Editar saque e o Editar receita precisam)
  versao: number // sobe quando um lançamento é salvo: recarrega
  onMudou?: () => void // uma ação numa folha mudou o saldo (a pílula relê)
}

// a folha de um lançamento aberto pela folha da categoria (feature 21): as
// da Home, o saque só leitura do Histórico e o Editar receita
type Item = Aberta | { tipo: 'so-leitura'; saque: SaqueConta } | { tipo: 'receita'; receita: Receita }

type Aba = 'despesas' | 'saques' | 'receitas'
type Campo = 'pessoa' | 'categoria' | 'status' | 'estado'
// os filtros de cada aba, guardados enquanto se está em Gráficos ('' = Todos)
type Filtros = Record<Aba, Partial<Record<Campo, string>>>

type Pronto = { tipo: 'pronto'; dados: Mes; categorias: Categoria[] }
type Lido = { tipo: 'erro' } | Pronto

async function buscar(mes: string): Promise<Lido> {
  const [dados, categorias] = await Promise.all([lerMes(mes), listarCategorias()])
  if (!dados) return { tipo: 'erro' }
  return { tipo: 'pronto', dados, categorias: categorias ?? [] }
}

const ABAS: { valor: Aba; nome: string }[] = [
  { valor: 'despesas', nome: 'Despesas' },
  { valor: 'saques', nome: 'Saques' },
  { valor: 'receitas', nome: 'Receitas' },
]
const STATUS: Opcao[] = [
  { valor: '', nome: 'Todos' },
  { valor: 'pending', nome: 'Pendente' },
  { valor: 'reserved', nome: 'Separada' },
  { valor: 'paid', nome: 'Paga' },
]
const ESTADO: Opcao[] = [
  { valor: '', nome: 'Todos' },
  { valor: 'pendente', nome: 'Pendente' },
  { valor: 'restituido', nome: 'Restituído' },
  { valor: 'sem-devolucao', nome: 'Sem devolução' },
]
const TITULO: Record<Campo, string> = { pessoa: 'Pessoa', categoria: 'Categoria', status: 'Status', estado: 'Estado' }

// A aba Gráficos (Graficos.png, GraficosSaques.png; feature 14): despesas,
// saques e receitas do mês por categoria, com filtros; o % da renda e cada
// saque dividido. O /api/month traz tudo pronto: aqui só se filtra, agrupa e
// soma (ADR 0004).
export default function Graficos({ mes, eu, users, today, versao, onMudou }: Props) {
  const [tentativa, setTentativa] = useState(0)
  const [aba, setAba] = useState<Aba>('despesas')
  const [filtros, setFiltros] = useState<Filtros>({ despesas: {}, saques: {}, receitas: {} })
  const [folha, setFolha] = useState<Campo | 'periodo' | null>(null)
  // a folha da categoria guarda só a categoria: a lista sai dos dados a cada
  // recarga (feature 21)
  const [categoriaAberta, setCategoriaAberta] = useState<string | null>(null)
  const [item, setItem] = useState<Item | null>(null)
  const [excluindoReceita, setExcluindoReceita] = useState(false)
  // o período (feature 19): um recorte de dias do mês do seletor, o mesmo nas
  // três abas; trocar de mês volta ao mês inteiro (null)
  const [periodo, setPeriodo] = useState<Periodo | null>(null)
  const [mesDoPeriodo, setMesDoPeriodo] = useState(mes)
  if (mesDoPeriodo !== mes) {
    setMesDoPeriodo(mes)
    setPeriodo(null)
  }
  const pedido = `${mes}|${versao}|${tentativa}`
  // a leitura guarda a última boa do mês: uma recarga que falha (depois de
  // uma ação numa folha) mantém os gráficos e as folhas com os dados de antes
  // e só avisa (feature 21); pedido novo de outro mês mostra o carregando
  const [lido, setLido] = useState<{ pedido: string; mes: string; valor: Lido; bom: Pronto | null } | null>(null)
  const atual = lido?.pedido === pedido ? lido.valor : null
  const estado = lido?.mes === mes ? lido.bom : null
  const falhou = atual?.tipo === 'erro'

  useEffect(() => {
    let ativo = true
    void buscar(mes).then((valor) => {
      if (ativo) setLido((antes) => ({ pedido, mes, valor, bom: valor.tipo === 'pronto' ? valor : antes?.mes === mes ? antes.bom : null }))
    })
    return () => {
      ativo = false
    }
  }, [mes, pedido])

  const tentarDeNovo = useCallback(() => setTentativa((n) => n + 1), [])
  // depois de uma ação numa folha: os gráficos e a pílula do saldo releem
  const mudou = () => {
    tentarDeNovo()
    onMudou?.()
  }
  // a resposta só fecha a folha se ela ainda for a aberta
  const concluir = (feito: Item) => {
    setItem((i) => (i === feito ? null : i))
    setExcluindoReceita(false)
    mudou()
  }

  if (estado === null && !falhou) {
    return (
      <output className="esqueletos" aria-label="Carregando">
        <span className="esqueleto esqueleto-cartao" />
        <span className="esqueleto esqueleto-lista" />
      </output>
    )
  }
  if (estado === null) {
    return (
      <div className="aviso-erro" role="alert">
        <p>Não deu para carregar os gráficos.</p>
        <button type="button" className="botao-contorno" onClick={tentarDeNovo}>
          Tentar de novo
        </button>
      </div>
    )
  }

  const { categorias } = estado
  const dados: Mes = {
    ...estado.dados,
    despesas: noPeriodo(estado.dados.despesas, periodo),
    receitas: noPeriodo(estado.dados.receitas, periodo),
    saques: noPeriodo(estado.dados.saques, periodo),
  }
  const categoria = (id: string) => categorias.find((c) => c.id === id)
  const usuario = (id: string) => users.find((u) => u.id === id)
  const guardado = filtros[aba]

  // o que entra no anel desta aba, e o rótulo do centro
  let fatias: Fatia[]
  let rotulo: string
  let campos: Campo[]
  let recorte: Recorte
  const doMes: { category_id: string }[] = aba === 'despesas' ? dados.despesas : aba === 'saques' ? dados.saques : dados.receitas
  // uma categoria que não está no mês (trocou de mês com ela filtrada) vale
  // como Todas: o chip não fica ativo à toa nem o gráfico vazio
  const f = { ...guardado, categoria: guardado.categoria && categoriasDoMes(doMes).includes(guardado.categoria) ? guardado.categoria : '' }
  const pessoa = f.pessoa || undefined
  const cat = f.categoria || undefined
  const nome = periodo ? rotuloPeriodo(periodo) : nomeMes(mes)
  // no centro do anel o período não quebra ao meio ("1 a 15 de dez." numa linha só)
  const noAnel = nome.replaceAll(' ', '\u00a0')
  // "dez." já fecha a frase: sem ponto a mais
  const vazio = periodo ? `Nada lançado ${periodo.de === periodo.ate ? 'em' : 'de'} ${nome}`.replace(/\.?$/, '.') : `Nada lançado em ${nome}.`
  if (aba === 'despesas') {
    const filtro: FiltroDespesas = { pessoa, categoria: cat, status: (f.status || undefined) as StatusDespesa | undefined }
    fatias = porCategoriaDespesas(dados.despesas, filtro)
    recorte = { aba, filtro }
    rotulo = `despesas · ${noAnel}`
    campos = ['pessoa', 'categoria', 'status']
  } else if (aba === 'saques') {
    const filtro: FiltroSaques = { pessoa, categoria: cat, estado: (f.estado || undefined) as EstadoSaque | undefined }
    fatias = porCategoriaSaques(dados.saques, filtro)
    recorte = { aba, filtro }
    rotulo =
      filtro.estado === 'pendente'
        ? 'falta restituir'
        : filtro.estado === 'restituido'
          ? `restituído · ${noAnel}`
          : filtro.estado === 'sem-devolucao'
            ? `sem devolução · ${noAnel}`
            : `saques · ${noAnel}`
    campos = ['pessoa', 'categoria', 'estado']
  } else {
    const filtro = { pessoa, categoria: cat }
    fatias = porCategoriaReceitas(dados.receitas, filtro)
    recorte = { aba, filtro }
    rotulo = `receitas · ${noAnel}`
    campos = ['pessoa', 'categoria']
  }

  const opcoes = (campo: Campo): Opcao[] => {
    if (campo === 'pessoa') return [{ valor: '', nome: 'Todos' }, ...users.map((u) => ({ valor: u.id, nome: u.name }))]
    if (campo === 'status') return STATUS
    if (campo === 'estado') return ESTADO
    const doMesNomeadas = categoriasDoMes(doMes)
      .map((id) => ({ valor: id, nome: categoria(id)?.name ?? 'Sem categoria' }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    return [{ valor: '', nome: 'Todas' }, ...doMesNomeadas]
  }
  const nomeDe = (campo: Campo) => opcoes(campo).find((o) => o.valor === (f[campo] ?? ''))?.nome ?? opcoes(campo)[0]!.nome
  const algumFiltro = campos.some((c) => f[c])
  const escolher = (campo: Campo, valor: string) => {
    setFiltros((antes) => ({ ...antes, [aba]: { ...antes[aba], [campo]: valor } }))
    setFolha(null)
  }

  const abrir = (l: Lancamento) => {
    if (l.tipo === 'despesa') setItem({ tipo: 'detalhe', despesa: l.item, categoria: categoria(l.item.category_id) })
    else if (l.tipo === 'receita') setItem({ tipo: 'receita', receita: l.item })
    else setItem(l.item.responsible_user_id === eu.id ? { tipo: 'saque', saque: l.item } : { tipo: 'so-leitura', saque: l.item })
  }
  // a pílula: Separar ou Pagar (a paga não tem), Restituir
  const agir = (l: Lancamento) => {
    if (l.tipo === 'despesa') setItem({ tipo: l.item.status === 'reserved' ? 'pagar' : 'separar', despesa: l.item })
    else if (l.tipo === 'saque') setItem({ tipo: 'restituir', saque: l.item, categoria: categoria(l.item.category_id) })
  }

  const aviso = falhou && (
    <div className="aviso-erro" role="alert">
      <p>Não deu para carregar os gráficos.</p>
      <button type="button" className="botao-contorno" onClick={tentarDeNovo}>
        Tentar de novo
      </button>
    </div>
  )

  return (
    <div className="graficos">
      {/* com uma folha aberta o fundo fica inerte: o aviso vai dentro dela */}
      {categoriaAberta === null && aviso}
      <fieldset className="segmentado">
        <legend className="visualmente-oculto">Gráfico de</legend>
        {ABAS.map((a) => (
          <button
            key={a.valor}
            type="button"
            className={a.valor === aba ? 'segmentado-opcao ativa' : 'segmentado-opcao'}
            aria-pressed={a.valor === aba}
            onClick={() => setAba(a.valor)}
          >
            {a.nome}
          </button>
        ))}
      </fieldset>

      <div className="chips-filtro">
        <ChipFiltro rotulo="Período" valor={rotuloPeriodo(periodo)} ativo={periodo !== null} onAbrir={() => setFolha('periodo')} />
        {campos.map((c) => (
          <ChipFiltro key={c} rotulo={TITULO[c]} valor={nomeDe(c)} ativo={Boolean(f[c])} onAbrir={() => setFolha(c)} />
        ))}
      </div>

      <section className="cartao-grafico">
        {fatias.length === 0 ? (
          <p className="graficos-vazio">{algumFiltro ? 'Nada para mostrar com esses filtros.' : vazio}</p>
        ) : (
          <>
            <Anel fatias={fatias.map((x) => ({ cor: categoria(x.categoriaId)?.color ?? '#8790AD', valor: x.valor }))} rotulo={rotulo} />
            <Legenda fatias={fatias} categoria={categoria} onAbrir={setCategoriaAberta} />
          </>
        )}
      </section>

      {aba === 'despesas' && <PctRenda mes={dados} users={users} doPeriodo={periodo !== null} />}
      {aba === 'saques' && (
        <CadaSaque
          saques={saquesFiltrados(dados.saques, { pessoa, categoria: cat, estado: (f.estado || undefined) as EstadoSaque | undefined })}
          categoria={categoria}
          usuario={usuario}
        />
      )}

      {categoriaAberta !== null && (
        <FolhaCategoria
          categoria={categoria(categoriaAberta)}
          subtitulo={`${ABAS.find((a) => a.valor === aba)!.nome} · ${nome}`}
          lancamentos={lancamentosDaCategoria(dados, recorte, categoriaAberta)}
          eu={eu}
          usuario={usuario}
          aviso={aviso}
          onAbrir={abrir}
          onAcao={agir}
          onFechar={() => setCategoriaAberta(null)}
        />
      )}
      {item?.tipo === 'so-leitura' && (
        <SaqueSoLeitura
          saque={item.saque}
          categoria={categoria(item.saque.category_id)}
          responsavel={usuario(item.saque.responsible_user_id)}
          onFechar={() => setItem(null)}
        />
      )}
      {item?.tipo === 'receita' && (
        <FormDespesa
          key={item.receita.id}
          tipo="receita"
          eu={eu}
          users={users}
          today={today}
          despesa={item.receita}
          onSalvo={() => concluir(item)}
          onExcluir={() => setExcluindoReceita(true)}
          onDesatualizada={mudou}
          onFechar={() => setItem(null)}
        />
      )}
      {item?.tipo === 'receita' && excluindoReceita && (
        <ExcluirLancamento
          tipo="receita"
          lancamento={item.receita}
          onExcluida={() => concluir(item)}
          onDesatualizada={mudou}
          onFechar={() => setExcluindoReceita(false)}
        />
      )}
      {item && item.tipo !== 'so-leitura' && item.tipo !== 'receita' && (
        <FolhaConta aberta={item} eu={eu} users={users} today={today} onFechar={() => setItem(null)} onConcluida={() => concluir(item)} onMudou={mudou} />
      )}
      {folha === 'periodo' && (
        <FolhaPeriodo
          mes={mes}
          atual={periodo}
          onEscolher={(p) => {
            setPeriodo(p)
            setFolha(null)
          }}
          onFechar={() => setFolha(null)}
        />
      )}
      {folha && folha !== 'periodo' && (
        <FolhaFiltro
          titulo={TITULO[folha]}
          opcoes={opcoes(folha)}
          atual={f[folha] ?? ''}
          onEscolher={(v) => escolher(folha, v)}
          onFechar={() => setFolha(null)}
        />
      )}
    </div>
  )
}
