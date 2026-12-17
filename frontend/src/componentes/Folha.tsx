import { X } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  titulo: string
  subtitulo?: string
  onFechar: () => void
  children: ReactNode
}

const FOCAVEIS = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

// Folha (bottom sheet) do design system: véu, alça, título e fechar. Modal
// de verdade: foco preso dentro, Esc/véu/x fecham e o foco volta a quem abriu.
export default function Folha({ titulo, subtitulo, onFechar, children }: Props) {
  const tituloId = useId()
  const ref = useRef<HTMLDialogElement>(null)
  const fechar = useRef(onFechar)
  useEffect(() => {
    fechar.current = onFechar
  }, [onFechar])

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    const folha = ref.current
    // o resto do app fica inerte (nem toque, nem leitor de tela) enquanto a
    // folha está aberta; ela mora num portal fora do #root
    const raiz = document.getElementById('root')
    raiz?.setAttribute('inert', '')
    folha?.querySelector<HTMLElement>(FOCAVEIS)?.focus()

    function onKey(e: KeyboardEvent) {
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
      raiz?.removeAttribute('inert')
      anterior?.focus()
    }
  }, [])

  return createPortal(
    <div className="folha-camada">
      <div className="folha-veu" data-testid="veu" onClick={() => fechar.current()} aria-hidden="true" />
      <dialog ref={ref} open className="folha" aria-modal="true" aria-labelledby={tituloId}>
        <div className="folha-alca" aria-hidden="true" />
        <header className="folha-cabecalho">
          <div>
            <h2 id={tituloId} className="folha-titulo">
              {titulo}
            </h2>
            {subtitulo && <p className="folha-subtitulo">{subtitulo}</p>}
          </div>
          <button type="button" className="botao-icone" aria-label="Fechar" onClick={() => fechar.current()}>
            <X size={22} aria-hidden="true" />
          </button>
        </header>
        {children}
      </dialog>
    </div>,
    document.body,
  )
}
