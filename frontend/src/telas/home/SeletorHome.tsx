import type { CSSProperties } from 'react'
import type { User } from '../../api/auth'
import Avatar from '../../componentes/Avatar'

type Props = { eu: User; users: User[]; pessoa: User; onEscolher: (u: User) => void }

// Seletor de home (Main.png, HomeOutro.png): "UserA · você" | "UserB". A
// metade ativa leva a cor da pessoa.
export default function SeletorHome({ eu, users, pessoa, onEscolher }: Props) {
  return (
    <fieldset className="seletor-home">
      <legend className="visualmente-oculto">Home de</legend>
      {users.map((u) => {
        const ativa = u.id === pessoa.id
        return (
          <button
            key={u.id}
            type="button"
            className={ativa ? 'seletor-home-opcao ativa' : 'seletor-home-opcao'}
            aria-pressed={ativa}
            style={ativa ? ({ '--cor-pessoa': u.color } as CSSProperties) : undefined}
            onClick={() => onEscolher(u)}
          >
            <Avatar nome={u.name} cor={u.color} tamanho={28} decorativo />
            <span>{u.id === eu.id ? `${u.name} · você` : u.name}</span>
          </button>
        )
      })}
    </fieldset>
  )
}
