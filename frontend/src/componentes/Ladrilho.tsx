import { createElement } from 'react'
import { iconeDe } from '../categorias/opcoes'

type Props = { cor: string; icone: string; tamanho?: number }

// Ladrilho da categoria: o ícone na cor dela, sobre fundo (12%) e borda (20%)
// da mesma cor. Decorativo: o nome da categoria vem sempre ao lado.
export default function Ladrilho({ cor, icone, tamanho = 44 }: Props) {
  return (
    <span
      className="ladrilho"
      aria-hidden="true"
      style={{ width: tamanho, height: tamanho, color: cor, background: `${cor}1F`, borderColor: `${cor}33` }}
    >
      {createElement(iconeDe(icone), { size: Math.round(tamanho * 0.45) })}
    </span>
  )
}
