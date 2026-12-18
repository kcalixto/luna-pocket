import { createElement } from 'react'
import { iconeDe } from '../categorias/opcoes'

// borda: cor da borda no lugar da da categoria (o tracejado verde-água do saque)
type Props = { cor: string; icone: string; tamanho?: number; borda?: string }

// Ladrilho da categoria: o ícone na cor dela, sobre fundo (12%) e borda (20%)
// da mesma cor. Decorativo: o nome da categoria vem sempre ao lado.
export default function Ladrilho({ cor, icone, tamanho = 44, borda }: Props) {
  return (
    <span
      className="ladrilho"
      aria-hidden="true"
      style={{ width: tamanho, height: tamanho, color: cor, background: `${cor}1F`, borderColor: borda ?? `${cor}33` }}
    >
      {createElement(iconeDe(icone), { size: Math.round(tamanho * 0.45) })}
    </span>
  )
}
