import { ArrowRight, Moon } from 'lucide-react'
import { formatarReais } from '../dinheiro'

type Props = { atual: number | null; delta: number }

// Prévia do saldo nas folhas de ação: só a soma na borda (o saldo vem pronto
// da API). Sem o saldo, não mostra nada.
export default function PreviaSaldo({ atual, delta }: Props) {
  if (atual === null) return null
  const novo = atual + delta
  return (
    <p className="previa-saldo" data-testid="previa-saldo">
      <Moon size={20} className="previa-saldo-lua" aria-hidden="true" />
      <span className="previa-saldo-rotulo">Saldo</span>
      <s className="previa-saldo-atual">{formatarReais(atual)}</s>
      <ArrowRight size={18} aria-hidden="true" />
      <span className="visualmente-oculto"> passa para </span>
      <strong className={novo < 0 ? 'previa-saldo-novo negativo' : 'previa-saldo-novo'}>{formatarReais(novo)}</strong>
    </p>
  )
}
