import { ChevronLeft, ChevronRight } from 'lucide-react'
import { mesAnterior, proximoMes, rotuloMes } from '../mes'

type Props = {
  mes: string
  mesAtual: string
  onMudar: (mes: string) => void
}

// ‹ · mês · ›. O toque no nome volta ao mês atual (decisão do dono, spec 04).
export default function SeletorMes({ mes, mesAtual, onMudar }: Props) {
  return (
    <nav className="seletor-mes" aria-label="Mês">
      <button type="button" className="botao-icone" aria-label="Mês anterior" onClick={() => onMudar(mesAnterior(mes))}>
        <ChevronLeft size={22} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="seletor-mes-nome"
        aria-current={mes === mesAtual ? 'date' : undefined}
        onClick={() => onMudar(mesAtual)}
      >
        {rotuloMes(mes)}
      </button>
      <button type="button" className="botao-icone" aria-label="Próximo mês" onClick={() => onMudar(proximoMes(mes))}>
        <ChevronRight size={22} aria-hidden="true" />
      </button>
    </nav>
  )
}
