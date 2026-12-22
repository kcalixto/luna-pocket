import { ArrowDownRight, ArrowUpRight, ChevronRight, HandCoins, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import type { User } from '../../api/auth'
import { formatarReais } from '../../dinheiro'
import type { TotaisGestao } from './totais'

type Props = { totais: TotaisGestao; users: User[] }

type Linha = { titulo: string; detalhe: string; valor: number; Icone: LucideIcon; classe: string; para?: string }

// Totais do mês da Gestão (Gestao.png): Receitas, Despesas e Saques, os dois juntos.
// Despesas e Saques abrem a tela de Despesas (feature 23); Saques, já filtrada.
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
      para: '/gestao/despesas',
    },
    {
      titulo: 'Saques',
      // o sem devolução (feature 20) entra no total; aparece só quando há
      detalhe: `restituído ${formatarReais(t.restituido)} · falta ${formatarReais(t.falta)}${t.semDevolucao > 0 ? ` · sem devolução ${formatarReais(t.semDevolucao)}` : ''}`,
      valor: t.saques,
      Icone: HandCoins,
      classe: 'total-saques',
      para: '/gestao/despesas?tipo=saques',
    },
  ]
  return (
    <ul className="totais-mes" aria-label="Totais do mês">
      {linhas.map(({ titulo, detalhe, valor, Icone, classe, para }) => {
        const conteudo = (
          <>
            <span className="total-icone" aria-hidden="true">
              <Icone size={22} />
            </span>
            <span className="total-texto">
              <strong className="total-titulo">
                {titulo}
                {para && <ChevronRight size={16} aria-hidden="true" />}
              </strong>
              <span className="total-detalhe">{detalhe}</span>
            </span>
            <span className="total-valor">{formatarReais(valor)}</span>
          </>
        )
        return (
          <li key={titulo} className={para ? `total-linha total-linha-link ${classe}` : `total-linha ${classe}`}>
            {para ? (
              <Link to={para} className="total-link">
                {conteudo}
              </Link>
            ) : (
              conteudo
            )}
          </li>
        )
      })}
    </ul>
  )
}
