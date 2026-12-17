import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import Avatar from './Avatar'

describe('Avatar', () => {
  it('é um <img> com o SVG do animal em data URI, fundo na cor da pessoa', () => {
    render(<Avatar nome="UserA" cor="#8E7CFF" tamanho={32} />)
    const img = screen.getByRole('img', { name: 'UserA' })
    const src = img.getAttribute('src') ?? ''
    expect(src.startsWith('data:image/svg+xml,')).toBe(true)
    expect(decodeURIComponent(src)).toContain('#8E7CFF')
    expect(img).toHaveAttribute('width', '32')
  })

  it('o nome é a seed: nomes diferentes, animais diferentes', () => {
    render(
      <>
        <Avatar nome="UserA" cor="#8E7CFF" tamanho={28} />
        <Avatar nome="UserB" cor="#8E7CFF" tamanho={28} />
      </>,
    )
    const [a, b] = screen.getAllByRole('img')
    expect(a!.getAttribute('src')).not.toBe(b!.getAttribute('src'))
  })

  it('decorativo quando o nome já está escrito ao lado', () => {
    const { container } = render(<Avatar nome="UserA" cor="#8E7CFF" tamanho={28} decorativo />)
    expect(container.querySelector('img')).toHaveAttribute('alt', '')
  })

  it('a versão da biblioteca é exata (o animal não pode mudar sozinho)', () => {
    expect(pkg.dependencies['animal-avatar-generator']).toBe('1.2.0')
  })
})
