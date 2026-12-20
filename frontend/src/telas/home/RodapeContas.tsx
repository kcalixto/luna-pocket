import MarcadorEstado from '../../componentes/MarcadorEstado'
import { formatarReais } from '../../dinheiro'
import type { ResumoHome } from './resumo'

// Rodapé de Contas a pagar (Main.png; 06-decisoes.md): Separado · Esperando
// separação · Pago até agora, das despesas do mês da pessoa da home. Somam o
// A pagar do card. A Gestão (feature 17) usa o mesmo, com os dois juntos e
// outro nome acessível (lá, "Totais do mês" é o card de cima).
type Props = { resumo: Pick<ResumoHome, 'separado' | 'esperando' | 'pago'>; rotulo?: string }

export default function RodapeContas({ resumo, rotulo = 'Totais do mês' }: Props) {
  return (
    <ul className="rodape-contas" aria-label={rotulo}>
      <li>
        <span className="rodape-contas-rotulo">
          <MarcadorEstado estado="reserved" />
          Separado
        </span>
        <strong className="rodape-contas-valor separado">{formatarReais(resumo.separado)}</strong>
      </li>
      <li>
        <span className="rodape-contas-rotulo">
          <MarcadorEstado estado="pending" />
          Esperando separação
        </span>
        <strong className="rodape-contas-valor">{formatarReais(resumo.esperando)}</strong>
      </li>
      <li>
        <span className="rodape-contas-rotulo">
          <MarcadorEstado estado="paid" />
          Pago até agora
        </span>
        <strong className="rodape-contas-valor pago">{formatarReais(resumo.pago)}</strong>
      </li>
    </ul>
  )
}
