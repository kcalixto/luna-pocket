import { CircleAlert } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { type Conta, contasAPagar } from '../../api/despesas'
import BarraSelecao from '../../componentes/BarraSelecao'
import EstadoVazio from '../../componentes/EstadoVazio'
import { useVoltar } from '../../componentes/Folha'
import LinhaDespesa from '../../componentes/LinhaDespesa'
import LinhaSaque from '../../componentes/LinhaSaque'
import FolhaConta, { type Aberta } from './FolhaConta'
import RodapeContas from './RodapeContas'
import type { ResumoHome } from './resumo'
import { chaveConta, somaSelecao } from './selecao'
import { useSegurar } from '../../segurar'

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
  onSelecionando?: (ativo: boolean) => void // o modo seleção abriu ou fechou (a Casca esconde o "+")
}

type Estado = { tipo: 'carregando' } | { tipo: 'erro' } | { tipo: 'pronto'; contas: Conta[]; categorias: Categoria[] }
type Lido = { tipo: 'erro' } | { tipo: 'pronto'; contas: Conta[]; categorias: Categoria[] }

async function buscar(mes: string, user?: string): Promise<Lido> {
  const [contas, categorias] = await Promise.all([contasAPagar(mes, user), listarCategorias()])
  if (!contas) return { tipo: 'erro' }
  return { tipo: 'pronto', contas, categorias: categorias ?? [] }
}

// "Contas a pagar · N" da Home (04-telas.md, Main): as despesas não pagas
// da pessoa efetiva, na ordem da API (atrasadas primeiro), e depois os saques
// pendentes dela (feature 11).
export default function ContasAPagar({ mes, eu, users, today = '', pessoa = eu, rodape, versao, onNovo, onMudou, onSelecionando }: Props) {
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

  // Modo seleção (feature 22): segurar uma conta marca; no modo, tocar marca
  // ou desmarca. A seleção é da lista (mês e home): trocar de lista ou uma
  // recarga que falha a zeram, e cada lista nova poda as marcadas que saíram
  // (uma conta que sai e volta não volta marcada).
  const [selecao, setSelecao] = useState<{ lista: string; marcadas: ReadonlySet<string> } | null>(null)
  if (selecao && (selecao.lista !== chaveLista || estado.tipo === 'erro')) setSelecao(null)
  else if (selecao && estado.tipo === 'pronto') {
    const naLista = new Set(estado.contas.map(chaveConta))
    const ficam = [...selecao.marcadas].filter((k) => naLista.has(k))
    if (ficam.length !== selecao.marcadas.size) setSelecao(ficam.length > 0 ? { lista: selecao.lista, marcadas: new Set(ficam) } : null)
  }
  const soma = selecao && estado.tipo === 'pronto' ? somaSelecao(estado.contas, selecao.marcadas) : null
  const selecionando = soma !== null && soma.quantidade > 0
  const marcar = (chave: string) => setSelecao((s) => ({ lista: chaveLista, marcadas: new Set(s?.lista === chaveLista ? [...s.marcadas, chave] : [chave]) }))
  const alternar = (chave: string) =>
    setSelecao((s) => {
      const marcadas = new Set(s?.lista === chaveLista ? s.marcadas : [])
      if (marcadas.has(chave)) marcadas.delete(chave)
      else marcadas.add(chave)
      return { lista: chaveLista, marcadas }
    })
  // o foco pelo teclado: entrar pela pílula (que sai do DOM) ou sair pelo x
  // (a barra desmonta) não pode deixar o foco no nada; ele vai ao corpo da
  // linha segurada, ou da primeira marcada
  const focar = useRef<string | null>(null)
  const listaRef = useRef<HTMLUListElement>(null)
  const primeiraMarcada = selecionando && estado.tipo === 'pronto' ? (estado.contas.map(chaveConta).find((k) => selecao?.marcadas.has(k)) ?? null) : null
  const sair = () => {
    focar.current = primeiraMarcada
    setSelecao(null)
  }
  const segurar = (chave: string) => {
    focar.current = chave
    marcar(chave)
  }
  // o voltar do Android e o Esc saem do modo (a mesma pilha das folhas)
  useVoltar(selecionando, sair)
  const avisar = useRef(onSelecionando)
  useEffect(() => {
    avisar.current = onSelecionando
  }, [onSelecionando])
  // o modo abriu ou fechou: avisa a Casca e, se o foco ficou no nada, o devolve
  useEffect(() => {
    avisar.current?.(selecionando)
    const chave = focar.current
    focar.current = null
    const ativo = document.activeElement
    if (!chave || (ativo && ativo !== document.body && ativo.isConnected)) return
    const li = [...(listaRef.current?.children ?? [])].find((el) => (el as HTMLElement).dataset.chave === chave)
    li?.querySelector<HTMLElement>('.linha-despesa-corpo')?.focus()
  }, [selecionando])
  useEffect(() => () => avisar.current?.(false), [])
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
    <FolhaConta aberta={aberta} eu={eu} users={users} today={today} onFechar={() => setAberta(null)} onConcluida={() => concluir(aberta)} onMudou={mudou} />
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
      <section className={selecionando ? 'contas-a-pagar selecionando' : 'contas-a-pagar'} aria-labelledby="contas-titulo">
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
          <ul ref={listaRef} className="lista-contas" aria-label="Contas a pagar">
            {contas.map((c) => {
              const chave = chaveConta(c)
              const marcada = selecionando ? (selecao?.marcadas.has(chave) ?? false) : undefined
              return (
                <ItemConta key={chave} chave={chave} onSegurar={() => segurar(chave)}>
                  {c.kind === 'expense' ? (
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
                      marcada={marcada}
                      onMarcar={() => alternar(chave)}
                    />
                  ) : (
                    <LinhaSaque
                      saque={c.withdrawal}
                      soLeitura={c.withdrawal.responsible_user_id !== eu.id}
                      categoria={categoria(c.withdrawal.category_id)}
                      pessoa={usuario(c.withdrawal.responsible_user_id)}
                      onAbrir={() => setAberta({ tipo: 'saque', saque: c.withdrawal })}
                      onRestituir={() => setAberta({ tipo: 'restituir', saque: c.withdrawal, categoria: categoria(c.withdrawal.category_id) })}
                      marcada={marcada}
                      onMarcar={() => alternar(chave)}
                    />
                  )}
                </ItemConta>
              )
            })}
          </ul>
          {rodape && rodape.aPagar > 0 && <RodapeContas resumo={rodape} />}
        </div>
        <BarraSelecao quantidade={selecionando ? soma.quantidade : 0} total={soma?.total ?? 0} onSair={sair} />
      </section>
    )
  }
}

// o item da lista com o toque longo (feature 22): o gesto vale para a linha
// inteira (corpo e pílula) e o menu de contexto chega pelo teclado também
function ItemConta({ chave, onSegurar, children }: { chave: string; onSegurar: () => void; children: ReactNode }) {
  const gestos = useSegurar(onSegurar)
  return (
    <li data-chave={chave} {...gestos}>
      {children}
    </li>
  )
}
