import { type MouseEvent, type PointerEvent, useEffect, useRef } from 'react'

const TEMPO = 500 // ms parado: o toque longo dos celulares
const FOLGA = 10 // px que o dedo pode mexer (mais que isso é rolar a lista)
const ESPERA_CLIQUE = 400 // ms depois de soltar em que o clique do gesto ainda chega

// Toque longo (feature 22): os handlers vão no contêiner da linha.
// - o dedo (ou o botão principal) parado por 500 ms dispara;
// - mexer mais de 10 px, soltar ou o pointercancel (o navegador assumiu a
//   rolagem) cancelam;
// - o menu de contexto também dispara, sem o menu do navegador: ele vem do
//   toque longo do Android (às vezes antes dos 500 ms), do botão direito e
//   da tecla de menu ou Shift+F10;
// - depois de disparar com o dedo apertado, o clique ao soltar é engolido
//   (não abre o Detalhe nem a pílula). Pelo teclado não há clique a engolir.
export function useSegurar(onSegurar: () => void) {
  const segurar = useRef(onSegurar)
  useEffect(() => {
    segurar.current = onSegurar
  }, [onSegurar])
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const inicio = useRef<{ x: number; y: number } | null>(null)
  const apertado = useRef(false)
  const disparou = useRef(false)
  const engolir = useRef(false)
  const limpar = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const desarmar = () => {
    clearTimeout(timer.current)
    timer.current = undefined
  }
  // os refs dos timers não mudam: a limpeza ao desmontar lê o valor da hora
  useEffect(() => {
    const t = timer
    const l = limpar
    return () => {
      clearTimeout(t.current)
      clearTimeout(l.current)
    }
  }, [])
  // o gesto acabou: a tecla de menu volta a disparar, e o clique a engolir
  // tem pouco tempo para chegar (no Android ele pode nem vir)
  const soltar = () => {
    desarmar()
    apertado.current = false
    disparou.current = false
    clearTimeout(limpar.current)
    if (engolir.current) limpar.current = setTimeout(() => (engolir.current = false), ESPERA_CLIQUE)
  }

  const disparar = () => {
    desarmar()
    disparou.current = true
    if (apertado.current) engolir.current = true
    segurar.current()
  }

  return {
    onPointerDown(e: PointerEvent) {
      desarmar()
      clearTimeout(limpar.current)
      disparou.current = false
      engolir.current = false
      // só o botão principal (o dedo) segura; o direito abre o menu de contexto
      apertado.current = e.button === 0
      if (e.button !== 0) return
      inicio.current = { x: e.clientX, y: e.clientY }
      timer.current = setTimeout(disparar, TEMPO)
    },
    onPointerMove(e: PointerEvent) {
      if (!timer.current || !inicio.current) return
      if (Math.hypot(e.clientX - inicio.current.x, e.clientY - inicio.current.y) > FOLGA) desarmar()
    },
    onPointerUp: soltar,
    onPointerCancel: soltar,
    onContextMenu(e: MouseEvent) {
      e.preventDefault()
      // com o dedo ainda apertado, o menu do toque longo não dispara de novo;
      // sem ponteiro (a tecla de menu), dispara toda vez (feature 23)
      if (!(disparou.current && apertado.current)) disparar()
    },
    onClickCapture(e: MouseEvent) {
      if (!engolir.current) return
      engolir.current = false
      e.preventDefault()
      e.stopPropagation()
    },
  }
}
