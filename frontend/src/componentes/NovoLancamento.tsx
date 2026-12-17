import { ArrowDownRight, ArrowUpRight, ChevronRight, HandCoins } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import Folha from './Folha'

type Props = { onFechar: () => void }

type Opcao = { nome: string; texto: string; Icone: LucideIcon; tipo: string }

const OPCOES: Opcao[] = [
  { nome: 'Despesa', texto: 'Uma conta da casa: única, fixa ou parcelada.', Icone: ArrowDownRight, tipo: 'despesa' },
  { nome: 'Receita', texto: 'Renda de referência. Não mexe no saldo.', Icone: ArrowUpRight, tipo: 'receita' },
  { nome: 'Saque', texto: 'Tirar do saldo por um tempo, para devolver depois.', Icone: HandCoins, tipo: 'saque' },
]

// Folha do botão "+" (04-telas.md, NovoLancamento). Os formulários chegam
// nas features 07 (despesa), 10 (receita) e 11 (saque); até lá, a opção só
// fecha a folha.
export default function NovoLancamento({ onFechar }: Props) {
  return (
    <Folha titulo="Novo lançamento" onFechar={onFechar}>
      <div className="opcoes-lancamento">
        {OPCOES.map(({ nome, texto, Icone, tipo }) => (
          <button key={tipo} type="button" className={`opcao-lancamento opcao-${tipo}`} onClick={onFechar}>
            <span className="opcao-lancamento-icone" aria-hidden="true">
              <Icone size={24} />
            </span>
            <span className="opcao-lancamento-texto">
              <strong>{nome}</strong>
              <span>{texto}</span>
            </span>
            <ChevronRight size={20} className="opcao-lancamento-seta" aria-hidden="true" />
          </button>
        ))}
      </div>
    </Folha>
  )
}
