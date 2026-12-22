import type { ReactNode } from 'react'
import { useSegurar } from '../segurar'

type Props = { chave: string; marcavel?: boolean; onSegurar: () => void; children: ReactNode }

// O item de uma lista com o toque longo (features 22 e 23): o gesto vale para
// a linha inteira (corpo e pílula) e o menu de contexto chega pelo teclado
// também. A linha que não se marca (o saque restituído) fica sem o gesto: um
// toque longo nela é um toque comum.
export default function ItemConta({ chave, marcavel = true, onSegurar, children }: Props) {
  const gestos = useSegurar(onSegurar)
  return (
    <li data-chave={chave} {...(marcavel ? gestos : {})}>
      {children}
    </li>
  )
}
