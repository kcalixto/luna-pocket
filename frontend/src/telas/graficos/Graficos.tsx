import { useCallback, useEffect, useState } from 'react'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { type Mes, lerMes } from '../../api/mes'
import { nomeMes } from '../../mes'
import Anel from './Anel'
import CadaSaque from './CadaSaque'
import ChipFiltro from './ChipFiltro'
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
  type StatusDespesa,
  categoriasDoMes,
  porCategoriaDespesas,
  porCategoriaReceitas,
  porCategoriaSaques,
  saquesFiltrados,
} from './agrupar'

type Props = {
  mes: string
  users: User[]
  versao: number // sobe quando um lançamento é salvo: recarrega
}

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
export default function Graficos({ mes, users, versao }: Props) {
  const [tentativa, setTentativa] = useState(0)
  const [aba, setAba] = useState<Aba>('despesas')
  const [filtros, setFiltros] = useState<Filtros>({ despesas: {}, saques: {}, receitas: {} })
  const [folha, setFolha] = useState<Campo | 'periodo' | null>(null)
  // o período (feature 19): um recorte de dias do mês do seletor, o mesmo nas
  // três abas; trocar de mês volta ao mês inteiro (null)
  const [periodo, setPeriodo] = useState<Periodo | null>(null)
  const [mesDoPeriodo, setMesDoPeriodo] = useState(mes)
  if (mesDoPeriodo !== mes) {
    setMesDoPeriodo(mes)
    setPeriodo(null)
  }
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
    rotulo = `despesas · ${noAnel}`
    campos = ['pessoa', 'categoria', 'status']
  } else if (aba === 'saques') {
    const filtro: FiltroSaques = { pessoa, categoria: cat, estado: (f.estado || undefined) as EstadoSaque | undefined }
    fatias = porCategoriaSaques(dados.saques, filtro)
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
    fatias = porCategoriaReceitas(dados.receitas, { pessoa, categoria: cat })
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

  return (
    <div className="graficos">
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
            <Legenda fatias={fatias} categoria={categoria} />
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
