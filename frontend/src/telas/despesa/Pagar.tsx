import { type DespesaConta, pagar } from '../../api/despesas'
import FolhaValor from './FolhaValor'

type Props = {
  despesa: DespesaConta
  onFeito: (d: DespesaConta) => void
  onFechar: () => void
  onDesatualizada?: () => void
}

// Folha "Pagar conta": não desenhada; o handoff manda seguir a Separar, sem
// a pessoa (pagar não guarda quem pagou). Pode ser mais que o separado.
export default function Pagar({ despesa, onFeito, onFechar, onDesatualizada }: Props) {
  return (
    <FolhaValor
      titulo="Pagar conta"
      rotulo="Quanto pagar"
      dica="Sugerido: o valor separado. Pode ser mais ou menos que isso."
      despesa={despesa}
      sugerido={despesa.reservation?.amount ?? despesa.effective_amount}
      sinal={-1}
      acao="Pagar"
      cor="var(--luna-separada)"
      classeBotao="botao-pagar"
      enviar={(valor) => pagar(despesa.id, valor)}
      onFeito={onFeito}
      onFechar={onFechar}
      onDesatualizada={onDesatualizada}
    />
  )
}
