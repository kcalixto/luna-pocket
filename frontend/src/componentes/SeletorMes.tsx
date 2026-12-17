import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useId } from 'react'
import { mesAnterior, proximoMes, rotuloMes } from '../mes'

type Props = {
  mes: string
  mesAtual: string
  onMudar: (mes: string) => void
}

// ‹ · mês · ›. O toque no nome volta ao mês atual (decisão do dono, spec 04).
export default function SeletorMes({ mes, mesAtual, onMudar }: Props) {
  const dicaId = useId()
  const noAtual = mes === mesAtual
  return (
    <fieldset className="seletor-mes">
      <legend className="visualmente-oculto">Mês</legend>
      <button type="button" className="botao-icone" aria-label="Mês anterior" onClick={() => onMudar(mesAnterior(mes))}>
        <ChevronLeft size={22} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="seletor-mes-nome"
        aria-current={noAtual ? 'date' : undefined}
        aria-describedby={noAtual ? undefined : dicaId}
        onClick={() => onMudar(mesAtual)}
      >
        {rotuloMes(mes)}
      </button>
      {!noAtual && (
        <span id={dicaId} className="visualmente-oculto">
          Toque para voltar ao mês atual.
        </span>
      )}
      <button type="button" className="botao-icone" aria-label="Próximo mês" onClick={() => onMudar(proximoMes(mes))}>
        <ChevronRight size={22} aria-hidden="true" />
      </button>
    </fieldset>
  )
}
