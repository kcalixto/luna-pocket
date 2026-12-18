import type { User } from '../../api/auth'
import type { Categoria } from '../../api/categorias'
import type { DespesaConta, SaqueConta } from '../../api/despesas'
import Detalhe from '../despesa/Detalhe'
import Pagar from '../despesa/Pagar'
import Separar from '../despesa/Separar'
import FormSaque from '../saque/FormSaque'
import Restituir from '../saque/Restituir'

// a folha aberta guarda a despesa (ou o saque) do momento em que abriu
// (e a categoria: uma recarga que falha não a tira do Detalhe aberto)
export type Aberta =
  | { tipo: 'detalhe' | 'separar' | 'pagar'; despesa: DespesaConta; categoria?: Categoria }
  | { tipo: 'restituir' | 'saque'; saque: SaqueConta; categoria?: Categoria }

type Props = {
  aberta: Aberta
  eu: User
  users: User[]
  today: string // o "Editar saque" precisa
  onFechar: () => void
  onConcluida: () => void // a ação terminou: quem abriu fecha (se ainda for a aberta) e recarrega
  onMudou: () => void // mudou algo sem fechar (desfazer no Detalhe, 409, 404): recarrega
}

// As folhas das linhas de conta (Detalhe, Separar, Pagar, Restituir e Editar
// saque), as mesmas na Home e na Gestão (feature 13).
export default function FolhaConta({ aberta, eu, users, today, onFechar, onConcluida, onMudou }: Props) {
  switch (aberta.tipo) {
    case 'detalhe':
      return (
        <Detalhe despesa={aberta.despesa} categoria={aberta.categoria} eu={eu} users={users} onMudou={onMudou} onExcluida={onConcluida} onFechar={onFechar} />
      )
    case 'separar':
      return <Separar despesa={aberta.despesa} eu={eu} users={users} onFeito={onConcluida} onFechar={onFechar} onDesatualizada={onMudou} />
    case 'pagar':
      return <Pagar despesa={aberta.despesa} onFeito={onConcluida} onFechar={onFechar} onDesatualizada={onMudou} />
    case 'restituir':
      return <Restituir saque={aberta.saque} categoria={aberta.categoria} onFeito={onConcluida} onFechar={onFechar} onDesatualizada={onMudou} />
    case 'saque':
      return (
        <FormSaque
          eu={eu}
          users={users}
          today={today}
          saque={aberta.saque}
          onSalvo={onConcluida}
          onMudou={onMudou}
          onExcluido={onConcluida}
          onFechar={onFechar}
          onDesatualizada={onMudou}
        />
      )
  }
}
