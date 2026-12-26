import { ArrowLeft } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import type { Conta, SaqueConta } from '../../api/despesas'
import { type Mes, lerMes } from '../../api/mes'
import Avatar from '../../componentes/Avatar'
import BarraSelecao from '../../componentes/BarraSelecao'
import BarraSuperior from '../../componentes/BarraSuperior'
import ItemConta from '../../componentes/ItemConta'
import LinhaDespesa from '../../componentes/LinhaDespesa'
import LinhaSaque from '../../componentes/LinhaSaque'
import SeletorMes from '../../componentes/SeletorMes'
import { formatarReais } from '../../dinheiro'
import { nomeMes } from '../../mes'
import ChipFiltro from '../graficos/ChipFiltro'
import FolhaFiltro, { type Opcao } from '../graficos/FolhaFiltro'
import FolhaPeriodo from '../graficos/FolhaPeriodo'
import { categoriasDoMes } from '../graficos/agrupar'
import { type Periodo, rotuloPeriodo } from '../graficos/periodo'
import FolhaConta, { type Aberta } from '../home/FolhaConta'
import FolhasLote from '../home/FolhasLote'
import { chaveConta, podeMarcar } from '../home/selecao'
import { useLote } from '../home/useLote'
import { useSelecao } from '../home/useSelecao'
import SaqueSoLeitura from '../saque/SaqueSoLeitura'
import { type EstadoSaqueLista, type Recorte, type TipoLista, lancamentosDoMes, totalLancamentos } from './filtro'

type Props = {
  origem: 'home' | 'gestao' // de onde veio: o voltar, a aba acesa e se há o chip Pessoa
  pessoa?: User // pela Home: a pessoa da home aberta
  mes: string
  mesAtual: string
  onMudarMes: (mes: string) => void // o mês é o do app (Casca)
  eu: User
  users: User[]
  today: string // AAAA-MM-DD do /api/me (o Editar saque precisa)
  versao: number // sobe quando um lançamento é salvo: recarrega
  onMudou?: () => void // uma ação numa folha mudou o saldo (a pílula relê)
  onSelecionando?: (ativo: boolean) => void // o modo seleção abriu ou fechou (a Casca esconde o "+")
}

// a folha de um lançamento: as da Home e o saque só leitura
type Item = Aberta | { tipo: 'so-leitura'; saque: SaqueConta }
type Campo = 'tipo' | 'status' | 'estado' | 'pessoa' | 'categoria'

type Pronto = { tipo: 'pronto'; dados: Mes; categorias: Categoria[] }
type Lido = { tipo: 'erro' } | Pronto

async function buscar(mes: string): Promise<Lido> {
  const [dados, categorias] = await Promise.all([lerMes(mes), listarCategorias()])
  if (!dados) return { tipo: 'erro' }
  return { tipo: 'pronto', dados, categorias: categorias ?? [] }
}

const TIPOS: Opcao[] = [
  { valor: 'tudo', nome: 'Tudo' },
  { valor: 'despesas', nome: 'Despesas' },
  { valor: 'saques', nome: 'Saques' },
]
const STATUS: Opcao[] = [
  { valor: '', nome: 'Todos' },
  { valor: 'pending', nome: 'Pendente' },
  { valor: 'reserved', nome: 'Separada' },
  { valor: 'paid', nome: 'Paga' },
]
// o sem devolução não entra nesta tela (decisão do dono: "na prática ele é uma receita")
const ESTADO: Opcao[] = [
  { valor: '', nome: 'Todos' },
  { valor: 'pendente', nome: 'Pendente' },
  { valor: 'restituido', nome: 'Restituído' },
]
const TITULO: Record<Campo, string> = { tipo: 'Tipo', status: 'Status', estado: 'Estado', pessoa: 'Pessoa', categoria: 'Categoria' }

// A tela de Despesas (feature 23): as despesas do mês em qualquer estado e os
// saques a restituir ou restituídos, com filtros, o total e o selecionar e
// somar da Home. Pela Gestão, dos dois; pela Home, da pessoa da home. O
// /api/month traz tudo pronto: aqui só se filtra e soma (ADR 0004).
export default function Despesas({ origem, pessoa, mes, mesAtual, onMudarMes, eu, users, today, versao, onMudou, onSelecionando }: Props) {
  const [busca] = useSearchParams()
  const [tentativa, setTentativa] = useState(0)
  // os filtros começam limpos a cada vez que a tela abre; pela linha Saques da Gestão, em Saques
  const [tipo, setTipo] = useState<TipoLista>(busca.get('tipo') === 'saques' ? 'saques' : 'tudo')
  const [filtros, setFiltros] = useState<Partial<Record<'status' | 'estado' | 'pessoa' | 'categoria', string>>>({})
  const [periodo, setPeriodo] = useState<Periodo | null>(null)
  const [mesDoPeriodo, setMesDoPeriodo] = useState(mes)
  // trocar de mês volta ao mês inteiro, como nos Gráficos
  if (mesDoPeriodo !== mes) {
    setMesDoPeriodo(mes)
    setPeriodo(null)
  }
  const [folha, setFolha] = useState<Campo | 'periodo' | null>(null)
  const [item, setItem] = useState<Item | null>(null)

  const pedido = `${mes}|${versao}|${tentativa}`
  // a última leitura boa do mês: uma recarga que falha mantém a lista e avisa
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
  const mudou = () => {
    tentarDeNovo()
    onMudou?.()
  }
  const concluir = (feito: Item) => {
    setItem((i) => (i === feito ? null : i))
    mudou()
  }

  const categorias = estado?.categorias ?? []
  const categoria = (id: string) => categorias.find((c) => c.id === id)
  const usuario = (id: string) => users.find((u) => u.id === id)
  const pessoaFixa = origem === 'home' ? (pessoa ?? eu).id : undefined
  // as categorias que aparecem no mês, no Tipo e na pessoa da home; uma que
  // não aparece (trocou de mês com ela filtrada) vale como Todas
  const doMes = estado ? categoriasDoMes(lancamentosDoMes(estado.dados, { tipo, pessoa: pessoaFixa }).map(itemDe)) : []
  const cat = filtros.categoria && doMes.includes(filtros.categoria) ? filtros.categoria : undefined
  const recorte: Recorte = {
    tipo,
    status: tipo !== 'saques' ? ((filtros.status || undefined) as Recorte['status']) : undefined,
    estado: tipo === 'saques' ? ((filtros.estado || undefined) as EstadoSaqueLista | undefined) : undefined,
    pessoa: pessoaFixa ?? (filtros.pessoa || undefined),
    categoria: cat,
    periodo,
  }
  const lista = estado ? lancamentosDoMes(estado.dados, recorte) : []
  const algumFiltro = tipo !== 'tudo' || Boolean(recorte.status || recorte.estado || (!pessoaFixa && recorte.pessoa) || cat || periodo)

  // a seleção é desta lista: mudar o mês, a home ou qualquer filtro a zera
  const chaveLista = [
    mes,
    pessoaFixa ?? '',
    tipo,
    recorte.status ?? '',
    recorte.estado ?? '',
    filtros.pessoa ?? '',
    cat ?? '',
    periodo?.de ?? '',
    periodo?.ate ?? '',
  ].join('|')
  const sel = useSelecao({ lista: chaveLista, contas: estado ? lista : null, erro: falhou, onSelecionando })
  // as ações em lote com as marcadas (feature 25)
  const lote = useLote(estado ? lista : null, sel.marcadas, eu.id)

  const campos: Campo[] = ['tipo', tipo === 'saques' ? 'estado' : 'status', ...(origem === 'gestao' ? (['pessoa'] as const) : []), 'categoria']
  const opcoes = (campo: Campo): Opcao[] => {
    if (campo === 'tipo') return TIPOS
    if (campo === 'status') return STATUS
    if (campo === 'estado') return ESTADO
    if (campo === 'pessoa') return [{ valor: '', nome: 'Todos' }, ...users.map((u) => ({ valor: u.id, nome: u.name }))]
    const nomeadas = doMes.map((id) => ({ valor: id, nome: categoria(id)?.name ?? 'Sem categoria' })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    return [{ valor: '', nome: 'Todas' }, ...nomeadas]
  }
  const valorDe = (campo: Campo) => (campo === 'tipo' ? tipo : campo === 'categoria' ? (cat ?? '') : (filtros[campo] ?? ''))
  const nomeDe = (campo: Campo) => opcoes(campo).find((o) => o.valor === valorDe(campo))?.nome ?? opcoes(campo)[0]!.nome
  const escolher = (campo: Campo, valor: string) => {
    if (campo === 'tipo') {
      // o Status ou o Estado que não existe no Tipo novo volta para Todos
      const novo = valor as TipoLista
      setTipo(novo)
      setFiltros((f) => (novo === 'saques' ? { ...f, status: '' } : { ...f, estado: '' }))
    } else {
      setFiltros((f) => ({ ...f, [campo]: valor }))
    }
    setFolha(null)
  }

  const abrir = (c: Conta) => {
    if (c.kind === 'expense') setItem({ tipo: 'detalhe', despesa: c.expense, categoria: categoria(c.expense.category_id) })
    else setItem(c.withdrawal.responsible_user_id === eu.id ? { tipo: 'saque', saque: c.withdrawal } : { tipo: 'so-leitura', saque: c.withdrawal })
  }

  const voltar = origem === 'home' ? { para: '/', nome: 'Home' } : { para: '/gestao', nome: 'Gestão' }
  const quem = origem === 'home' ? [pessoa ?? eu] : users

  return (
    <>
      <BarraSuperior titulo="Despesas">
        <span className="avatares-sobrepostos">
          {quem.map((u) => (
            <Avatar key={u.id} nome={u.name} cor={u.color} tamanho={32} />
          ))}
        </span>
      </BarraSuperior>
      <div className="despesas-topo">
        <Link to={voltar.para} className="voltar" aria-label={`Voltar para a ${voltar.nome}`}>
          <ArrowLeft size={20} aria-hidden="true" />
          {voltar.nome}
        </Link>
      </div>
      <SeletorMes mes={mes} mesAtual={mesAtual} onMudar={onMudarMes} />
      <section className={sel.selecionando ? 'contas-a-pagar despesas selecionando' : 'contas-a-pagar despesas'} aria-label="Despesas do mês">
        <div className="chips-filtro">
          {campos.map((c) => (
            <ChipFiltro key={c} rotulo={TITULO[c]} valor={nomeDe(c)} ativo={c === 'tipo' ? tipo !== 'tudo' : Boolean(valorDe(c))} onAbrir={() => setFolha(c)} />
          ))}
          <ChipFiltro rotulo="Período" valor={rotuloPeriodo(periodo)} ativo={periodo !== null} onAbrir={() => setFolha('periodo')} />
        </div>
        {estado !== null && falhou && aviso()}
        {conteudo()}
        <BarraSelecao quantidade={sel.quantidade} total={sel.total} onSair={sel.sair} onAcoes={lote.abrir} />
      </section>

      {item?.tipo === 'so-leitura' && (
        <SaqueSoLeitura
          saque={item.saque}
          categoria={categoria(item.saque.category_id)}
          responsavel={usuario(item.saque.responsible_user_id)}
          onFechar={() => setItem(null)}
        />
      )}
      {item && item.tipo !== 'so-leitura' && (
        <FolhaConta aberta={item} eu={eu} users={users} today={today} onFechar={() => setItem(null)} onConcluida={() => concluir(item)} onMudou={mudou} />
      )}
      <FolhasLote
        lote={lote}
        eu={eu}
        users={users}
        onFeito={() => {
          sel.sair()
          mudou()
        }}
        onMudou={mudou}
      />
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
          atual={valorDe(folha)}
          onEscolher={(v) => escolher(folha, v)}
          onFechar={() => setFolha(null)}
        />
      )}
    </>
  )

  function aviso() {
    return (
      <div className="aviso-erro" role="alert">
        <p>Não deu para carregar as despesas.</p>
        <button type="button" className="botao-contorno" onClick={tentarDeNovo}>
          Tentar de novo
        </button>
      </div>
    )
  }

  function conteudo() {
    if (estado === null && !falhou) {
      return (
        <output className="esqueletos" aria-label="Carregando">
          <span className="esqueleto esqueleto-lista" />
        </output>
      )
    }
    if (estado === null) return aviso()
    // o total é uma região viva sempre montada: o vazio dos filtros e a volta da lista são anunciados
    const vazio = lista.length === 0
    return (
      <>
        <output className={vazio ? 'despesas-total lista-vazia' : 'despesas-total'} aria-live="polite">
          {vazio
            ? algumFiltro
              ? 'Nada com esses filtros.'
              : `Nada lançado em ${nomeMes(mes)}.`
            : `${lista.length === 1 ? '1 lançamento' : `${lista.length} lançamentos`} · ${formatarReais(totalLancamentos(lista))}`}
        </output>
        {!vazio && (
          <div className="cartao-contas">
            <ul ref={sel.listaRef} className="lista-contas" aria-label="Lançamentos">
              {lista.map((c) => {
                const chave = chaveConta(c)
                return (
                  <ItemConta key={chave} chave={chave} marcavel={podeMarcar(c)} onSegurar={() => sel.segurar(c)}>
                    {c.kind === 'expense' ? (
                      <LinhaDespesa
                        despesa={c.expense}
                        categoria={categoria(c.expense.category_id)}
                        pessoa={usuario(c.expense.effective_user_id)}
                        onAbrir={() => abrir(c)}
                        onAcao={() => setItem({ tipo: c.expense.status === 'reserved' ? 'pagar' : 'separar', despesa: c.expense })}
                        marcada={sel.marcada(c)}
                        onMarcar={() => sel.alternar(c)}
                      />
                    ) : (
                      <LinhaSaque
                        saque={c.withdrawal}
                        soLeitura={c.withdrawal.responsible_user_id !== eu.id}
                        onVer={() => abrir(c)}
                        categoria={categoria(c.withdrawal.category_id)}
                        pessoa={usuario(c.withdrawal.responsible_user_id)}
                        onAbrir={() => abrir(c)}
                        onRestituir={() => setItem({ tipo: 'restituir', saque: c.withdrawal, categoria: categoria(c.withdrawal.category_id) })}
                        marcada={sel.marcada(c)}
                        onMarcar={() => sel.alternar(c)}
                        semToque={sel.travada(c)}
                      />
                    )}
                  </ItemConta>
                )
              })}
            </ul>
          </div>
        )}
      </>
    )
  }
}

const itemDe = (c: Conta) => (c.kind === 'expense' ? c.expense : c.withdrawal)
