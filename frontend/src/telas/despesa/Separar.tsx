import { useState } from 'react'
import type { User } from '../../api/auth'
import { type DespesaConta, separar } from '../../api/despesas'
import OpcoesPessoa from '../../componentes/OpcoesPessoa'
import FolhaValor from './FolhaValor'

type Props = {
  despesa: DespesaConta
  eu: User
  users: User[]
  onFeito: (d: DespesaConta) => void
  onFechar: () => void
  onDesatualizada?: () => void
}

// Folha "Separar dinheiro" (Separar.png, 05-fluxos.md): separar é o
// pagamento de fato e a despesa passa a contar para quem separou.
export default function Separar({ despesa, eu, users, onFeito, onFechar, onDesatualizada }: Props) {
  const [quem, setQuem] = useState(eu.id)
  return (
    <FolhaValor
      titulo="Separar dinheiro"
      rotulo="Quanto separar"
      dica="Sugerido: o valor da despesa. Ajuste se a conta veio diferente."
      despesa={despesa}
      sugerido={despesa.amount}
      sinal={1}
      acao="Separar"
      cor="var(--luna-luar)"
      classeBotao="botao-primario"
      nota="Separar é o pagamento de fato: a despesa passa a contar para quem separou."
      enviar={(valor) => separar(despesa.id, valor, quem)}
      onFeito={onFeito}
      onFechar={onFechar}
      onDesatualizada={onDesatualizada}
    >
      <div className="folha-valor-pessoa">
        <span className="campo-valor-rotulo" aria-hidden="true">
          Quem está separando
        </span>
        <OpcoesPessoa nome="quem-separa" legenda="Quem está separando" users={users} eu={eu} valor={quem} onMudar={setQuem} />
      </div>
    </FolhaValor>
  )
}
