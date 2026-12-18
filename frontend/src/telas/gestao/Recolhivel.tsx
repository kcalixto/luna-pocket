import { ChevronDown } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'

type Props = {
  resumo: ReactNode // o que a linha fechada mostra
  rotuloLista: string // o nome da lista aberta
  children: ReactNode // os <li> da lista aberta
}

// Linha recolhível do fim de uma lista da Gestão ("2 pagas este mês ▾"):
// um botão com aria-expanded que abre a lista embaixo dele.
export default function Recolhivel({ resumo, rotuloLista, children }: Props) {
  const [aberta, setAberta] = useState(false)
  const id = useId()
  return (
    <div className="recolhivel">
      <button type="button" className="recolhivel-botao" aria-expanded={aberta} aria-controls={aberta ? id : undefined} onClick={() => setAberta((a) => !a)}>
        {resumo}
        <ChevronDown className={aberta ? 'recolhivel-chevron aberta' : 'recolhivel-chevron'} size={20} aria-hidden="true" />
      </button>
      {aberta && (
        <ul id={id} className="lista-contas recolhivel-lista" aria-label={rotuloLista}>
          {children}
        </ul>
      )}
    </div>
  )
}
