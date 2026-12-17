import { Check, Delete } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { VALOR_MAXIMO, deCentavos, formatarExpressao, pressionar, resultadoEmCentavos } from '../../calculadora'
import Folha from '../../componentes/Folha'
import { formatarReais } from '../../dinheiro'

type Props = {
  valor: number // centavos do campo: a calculadora abre com ele
  subtitulo: string
  onUsar: (centavos: number) => void
  onFechar: () => void
}

type Tecla = { tecla: string; texto: string; nome: string; tipo?: 'op' | 'igual' | 'acao' }

// ordem da grade 4×5 da captura; o = ocupa 2 linhas (CSS)
const TECLAS: Tecla[] = [
  { tecla: 'C', texto: 'C', nome: 'Limpar', tipo: 'acao' },
  { tecla: 'apagar', texto: '', nome: 'Apagar', tipo: 'acao' },
  { tecla: '/', texto: '÷', nome: 'Dividir', tipo: 'op' },
  { tecla: '*', texto: '×', nome: 'Vezes', tipo: 'op' },
  { tecla: '7', texto: '7', nome: '7' },
  { tecla: '8', texto: '8', nome: '8' },
  { tecla: '9', texto: '9', nome: '9' },
  { tecla: '-', texto: '−', nome: 'Menos', tipo: 'op' },
  { tecla: '4', texto: '4', nome: '4' },
  { tecla: '5', texto: '5', nome: '5' },
  { tecla: '6', texto: '6', nome: '6' },
  { tecla: '+', texto: '+', nome: 'Mais', tipo: 'op' },
  { tecla: '1', texto: '1', nome: '1' },
  { tecla: '2', texto: '2', nome: '2' },
  { tecla: '3', texto: '3', nome: '3' },
  { tecla: '=', texto: '=', nome: 'Igual', tipo: 'igual' },
  { tecla: '.', texto: ',', nome: 'Vírgula' },
  { tecla: '0', texto: '0', nome: '0' },
  { tecla: '00', texto: '00', nome: '00' },
]

// teclado físico (desktop) → tecla da calculadora
function teclaDe(e: KeyboardEvent): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null
  if (/^\d$/.test(e.key)) return e.key
  switch (e.key) {
    case ',':
    case '.':
      return '.'
    case '+':
    case '-':
    case '*':
    case '/':
      return e.key
    case '=':
    case 'Enter':
      return '='
    case 'Backspace':
      return 'apagar'
    case 'Delete':
    case 'c':
    case 'C':
      return 'C'
    default:
      return null
  }
}

// Calculadora do campo de valor (04-telas.md, Calculadora): folha empilhada
// sobre o formulário. "Usar" devolve os centavos e fecha.
export default function Calculadora({ valor, subtitulo, onUsar, onFechar }: Props) {
  const [expr, setExpr] = useState(() => deCentavos(valor))
  const visorRef = useRef<HTMLOutputElement>(null)
  const centavos = resultadoEmCentavos(expr)
  const valido = centavos !== null && centavos > 0 && centavos <= VALOR_MAXIMO

  useEffect(() => {
    // a Folha (filha, efeito antes) põe o foco no "Fechar"; aqui ele vai
    // para o visor, para o Enter do teclado físico calcular em vez de fechar
    visorRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      const t = teclaDe(e)
      if (!t) return
      // Enter (e espaço) num botão focado continua sendo o clique dele
      if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) return
      e.preventDefault()
      setExpr((x) => pressionar(x, t))
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <Folha titulo="Calculadora" subtitulo={subtitulo} onFechar={onFechar}>
      <output ref={visorRef} tabIndex={-1} className="calc-visor" data-testid="visor" aria-live="polite">
        <span className="calc-expressao">{formatarExpressao(expr)}</span>
        <span className="calc-resultado">{centavos === null ? '—' : formatarReais(centavos)}</span>
      </output>
      <div className="calc-teclado">
        {TECLAS.map(({ tecla, texto, nome, tipo }) => (
          <button
            key={tecla}
            type="button"
            className={`calc-tecla${tipo ? ` calc-${tipo}` : ''}`}
            aria-label={nome === texto ? undefined : nome}
            onClick={() => setExpr((x) => pressionar(x, tecla))}
          >
            {tecla === 'apagar' ? <Delete size={22} aria-hidden="true" /> : texto}
          </button>
        ))}
      </div>
      <button type="button" className="botao-primario botao-com-icone" disabled={!valido} onClick={() => valido && onUsar(centavos)}>
        <Check size={20} aria-hidden="true" />
        {valido ? `Usar ${formatarReais(centavos)}` : 'Usar'}
      </button>
    </Folha>
  )
}
