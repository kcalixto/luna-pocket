import { X } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  titulo: string
  subtitulo?: string
  onFechar: () => void
  // "alta": formulário que ocupa a tela (FormDespesa), com o x à esquerda
  alta?: boolean
  // à esquerda do título (o ladrilho no Detalhe da despesa)
  icone?: ReactNode
  // botões do cabeçalho no lugar do x (lápis e lixeira no Detalhe.png);
  // Esc, véu e voltar continuam fechando
  acoes?: ReactNode
  // diálogo no meio da tela (Alcance.png): sem alça nem x, o Cancelar fecha
  centro?: boolean
  children: ReactNode
}

const FOCAVEIS = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

// Folhas abertas, de baixo para cima. Só a de cima responde a Esc, Tab e ao
// voltar do navegador; as de baixo ficam inertes. Uma entrada sem camada é
// uma camada que não é folha (o modo de seleção da Home, feature 22, pelo
// useVoltar): ela só ouve o voltar e o Esc, e nada fica inerte por ela.
// origem é quem abriu a folha: o foco volta para lá quando ela fecha.
type Aberta = { camada?: HTMLElement; origem?: HTMLElement | null; fechar: () => void; naHistoria: boolean }
const pilha: Aberta[] = []
// voltas que a própria Folha pediu (fechou pelo x/Esc/véu): o popstate delas
// não fecha nada
let voltasIgnoradas = 0
let ouvindo = false
// entradas do histórico de folhas que fecharam e ainda não foram devolvidas.
// A devolução (history.go) espera a tarefa seguinte: se outra folha abre no
// mesmo instante (o "+" → Despesa), ela herda a entrada em vez de empilhar
// outra. No Chrome, um back() seguido de pushState perde a entrada nova.
let orfas = 0
let devolucao: ReturnType<typeof setTimeout> | undefined

// Há folha aberta? (o pwa.ts não procura versão nova com formulário aberto)
export function haFolhaAberta(): boolean {
  return pilha.length > 0
}

function devolver() {
  devolucao = undefined
  if (orfas === 0) return
  const n = orfas
  orfas = 0
  // a entrada de cima não é mais nossa: houve navegação por cima (com o modo
  // seleção aberto, tocar noutra aba). Voltar levaria o roteador de volta à
  // tela de antes; as entradas ficam para trás, "mortas" (feature 22)
  if ((history.state as { lunaFolha?: number } | null)?.lunaFolha === undefined) return
  voltasIgnoradas++
  history.go(-n)
}

// a folha mais de cima (a entrada sem camada não conta)
function camadaDeCima(): HTMLElement | undefined {
  for (let i = pilha.length - 1; i >= 0; i--) {
    const c = pilha[i]!.camada
    if (c) return c
  }
  return undefined
}

// entra na pilha e no histórico (herdando a entrada de quem acabou de fechar)
function empilhar(eu: Aberta) {
  if (orfas > 0) orfas--
  // mantém o state do roteador (idx) para ele não ver navegação
  else history.pushState({ ...(history.state as object | null), lunaFolha: pilha.length + 1 }, '')
  pilha.push(eu)
  if (!ouvindo) {
    // fica ligado para sempre: o popstate de um history.back() chega depois
    // de a última folha sumir e ainda precisa descontar voltasIgnoradas
    window.addEventListener('popstate', aoVoltar)
    ouvindo = true
  }
}

function desempilhar(eu: Aberta) {
  pilha.splice(pilha.indexOf(eu), 1)
  if (eu.naHistoria) {
    // fechou pelo x/Esc/véu/código: consome a entrada, senão o próximo
    // voltar fica "morto"
    orfas++
    devolucao ??= setTimeout(devolver, 0)
  }
}

function aoVoltar() {
  if (voltasIgnoradas > 0) {
    voltasIgnoradas--
    return
  }
  const topo = pilha[pilha.length - 1]
  if (!topo) return
  topo.naHistoria = false
  topo.fechar()
}

// Folha (bottom sheet) do design system: véu, alça, título e fechar. Modal
// de verdade: foco preso dentro, Esc/véu/x fecham e o foco volta a quem abriu.
// Empilha (a calculadora abre sobre o formulário) e entra no histórico: o
// voltar do Android fecha a folha de cima em vez de trocar de tela.
export default function Folha({ titulo, subtitulo, onFechar, alta = false, icone, acoes, centro = false, children }: Props) {
  const tituloId = useId()
  const ref = useRef<HTMLDialogElement>(null)
  const camadaRef = useRef<HTMLDivElement>(null)
  const fechar = useRef(onFechar)
  useEffect(() => {
    fechar.current = onFechar
  }, [onFechar])

  useEffect(() => {
    const origem = document.activeElement as HTMLElement | null
    const folha = ref.current
    const camada = camadaRef.current!
    // o resto do app fica inerte (nem toque, nem leitor de tela) enquanto a
    // folha está aberta; ela mora num portal fora do #root
    const raiz = document.getElementById('root')
    raiz?.setAttribute('inert', '')
    camadaDeCima()?.setAttribute('inert', '')
    const eu: Aberta = { camada, origem, fechar: () => fechar.current(), naHistoria: true }
    empilhar(eu)
    folha?.querySelector<HTMLElement>(FOCAVEIS)?.focus()

    function onKey(e: KeyboardEvent) {
      if (pilha[pilha.length - 1] !== eu) return
      if (e.key === 'Escape') {
        e.preventDefault()
        fechar.current()
        return
      }
      if (e.key !== 'Tab' || !folha) return
      const itens = [...folha.querySelectorAll<HTMLElement>(FOCAVEIS)]
      const primeiro = itens[0]
      const ultimo = itens[itens.length - 1]
      if (!primeiro || !ultimo) return
      if (!folha.contains(document.activeElement)) {
        e.preventDefault()
        primeiro.focus()
      } else if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault()
        ultimo.focus()
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault()
        primeiro.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      // fechando junto com a folha aberta de dentro dela (Nova categoria sobre
      // Escolher categoria): o React limpa esta primeiro, com a de baixo ainda
      // inerte, e o botão que abriu a de cima já saiu da tela. A de cima, a
      // última a sair, herda a origem e devolve o foco (feature 24)
      const acima = pilha[pilha.indexOf(eu) + 1]
      if (acima?.origem && folha?.contains(acima.origem)) acima.origem = eu.origem
      desempilhar(eu)
      const topo = camadaDeCima()
      if (topo) topo.removeAttribute('inert')
      else raiz?.removeAttribute('inert')
      eu.origem?.focus()
    }
  }, [])

  return createPortal(
    <div ref={camadaRef} className="folha-camada">
      <div className="folha-veu" data-testid="veu" onClick={() => fechar.current()} aria-hidden="true" />
      <dialog ref={ref} open className={centro ? 'folha folha-centro' : alta ? 'folha folha-alta' : 'folha'} aria-modal="true" aria-labelledby={tituloId}>
        {!centro && <div className="folha-alca" aria-hidden="true" />}
        <header className="folha-cabecalho">
          <div className={icone ? 'folha-cabecalho-com-icone' : undefined}>
            {icone}
            <div>
              <h2 id={tituloId} className="folha-titulo">
                {titulo}
              </h2>
              {subtitulo && <p className="folha-subtitulo">{subtitulo}</p>}
            </div>
          </div>
          {acoes ? (
            <div className="folha-acoes">{acoes}</div>
          ) : (
            !centro && (
              <button type="button" className="botao-icone" aria-label="Fechar" onClick={() => fechar.current()}>
                <X size={22} aria-hidden="true" />
              </button>
            )
          )}
        </header>
        {children}
      </dialog>
    </div>,
    document.body,
  )
}

// Uma camada que não é folha (o modo de seleção da Home, feature 22): enquanto
// ativa, entra na mesma pilha e no histórico das folhas. O voltar do
// navegador e o Esc chamam onFechar, mas só quando ela está por cima (uma
// folha aberta depois fecha primeiro). Sair pelo código devolve a entrada.
export function useVoltar(ativo: boolean, onFechar: () => void) {
  const fechar = useRef(onFechar)
  useEffect(() => {
    fechar.current = onFechar
  }, [onFechar])

  useEffect(() => {
    if (!ativo) return
    const eu: Aberta = { fechar: () => fechar.current(), naHistoria: true }
    empilhar(eu)
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || pilha[pilha.length - 1] !== eu) return
      e.preventDefault()
      fechar.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      desempilhar(eu)
    }
  }, [ativo])
}
