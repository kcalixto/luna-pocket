import type { User } from '../api/auth'
import Avatar from './Avatar'

type Props = {
  nome: string // name do grupo de rádios
  legenda: string
  users: User[]
  valor: string
  onMudar: (userId: string) => void
  eu?: User // marca "· você"
  className?: string
  travado?: boolean // o responsável do saque não muda depois de lançado
}

// Os dois avatares como rádio (Responsável na Nova despesa, Quem está
// separando no Separar). A legend é filha direta do fieldset para dar nome ao
// grupo; o rótulo visível fica com quem usa.
export default function OpcoesPessoa({ nome, legenda, users, valor, onMudar, eu, className, travado = false }: Props) {
  return (
    <fieldset className={className ?? 'grupo-pessoa'} disabled={travado}>
      <legend className="visualmente-oculto">{legenda}</legend>
      <div className="opcoes-pessoa">
        {users.map((u) => (
          <label key={u.id} className="opcao-pessoa" style={valor === u.id ? { borderColor: u.color, background: `${u.color}2E` } : undefined}>
            <input type="radio" name={nome} className="visualmente-oculto" value={u.id} checked={valor === u.id} onChange={() => onMudar(u.id)} />
            <Avatar nome={u.name} cor={u.color} tamanho={28} decorativo />
            <span className="opcao-pessoa-nome">{eu?.id === u.id ? `${u.name} · você` : u.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
