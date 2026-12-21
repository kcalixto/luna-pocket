import { ArrowDownRight, ArrowUpRight, HandCoins, type LucideIcon } from 'lucide-react'
import type { User } from '../../api/auth'
import { formatarReais } from '../../dinheiro'
import type { TotaisGestao } from './totais'

type Props = { totais: TotaisGestao; users: User[] }

type Linha = { titulo: string; detalhe: string; valor: number; Icone: LucideIcon; classe: string }

// Totais do mês da Gestão (Gestao.png): Receitas, Despesas e Saques, os dois juntos.
export default function TotaisMes({ totais: t, users }: Props) {
  const linhas: Linha[] = [
    {
      titulo: 'Receitas',
      detalhe: users.map((u) => `${u.name} ${formatarReais(t.receitasPor[u.id] ?? 0)}`).join(' · '),
      valor: t.receitas,
      Icone: ArrowUpRight,
      classe: 'total-receitas',
    },
    {
      titulo: 'Despesas',
      detalhe: `pagas ${formatarReais(t.pagas)} · abertas ${formatarReais(t.abertas)}`,
      valor: t.despesas,
      Icone: ArrowDownRight,
      classe: 'total-despesas',
    },
    {
      titulo: 'Saques',
      // o sem devolução (feature 20) entra no total; aparece só quando há
      detalhe: `restituído ${formatarReais(t.restituido)} · falta ${formatarReais(t.falta)}${t.semDevolucao > 0 ? ` · sem devolução ${formatarReais(t.semDevolucao)}` : ''}`,
      valor: t.saques,
      Icone: HandCoins,
      classe: 'total-saques',
    },
  ]
  return (
    <ul className="totais-mes" aria-label="Totais do mês">
      {linhas.map(({ titulo, detalhe, valor, Icone, classe }) => (
        <li key={titulo} className={`total-linha ${classe}`}>
          <span className="total-icone" aria-hidden="true">
            <Icone size={22} />
          </span>
          <span className="total-texto">
            <strong className="total-titulo">{titulo}</strong>
            <span className="total-detalhe">{detalhe}</span>
          </span>
          <span className="total-valor">{formatarReais(valor)}</span>
        </li>
      ))}
    </ul>
  )
}
