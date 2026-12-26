import type { User } from '../../api/auth'
import AcoesLote from './AcoesLote'
import ConfirmarLote from './ConfirmarLote'
import type { useLote } from './useLote'

type Props = {
  lote: ReturnType<typeof useLote>
  eu: User
  users: User[]
  onFeito: () => void // gravou: sai da seleção e recarrega
  onMudou: () => void // a lista ficou velha: só recarrega
}

// As folhas do lote. Ficam fora dos ramos de carregando e erro da tela, como a
// FolhaConta: a recarga não as fecha.
export default function FolhasLote({ lote, eu, users, onFeito, onMudou }: Props) {
  if (lote.etapa === null) return null
  if (lote.etapa === 'acoes') return <AcoesLote acoes={lote.acoes} fora={lote.fora} onEscolher={lote.escolher} onFechar={lote.fechar} />
  return (
    <ConfirmarLote
      acao={lote.etapa}
      eu={eu}
      users={users}
      onFeito={() => {
        lote.fechar()
        onFeito()
      }}
      onMudou={onMudou}
      onFechar={lote.fechar}
    />
  )
}
