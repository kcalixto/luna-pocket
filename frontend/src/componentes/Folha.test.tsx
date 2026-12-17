import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import Folha from './Folha'

function Teste() {
  const [aberta, setAberta] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAberta(true)}>
        Abrir
      </button>
      {aberta && (
        <Folha titulo="Novo lançamento" onFechar={() => setAberta(false)}>
          <button type="button">Dentro</button>
        </Folha>
      )}
    </>
  )
}

async function abrir() {
  const user = userEvent.setup()
  render(<Teste />)
  await user.click(screen.getByRole('button', { name: 'Abrir' }))
  return user
}

describe('Folha', () => {
  it('é um diálogo modal com o título como nome, e o foco entra nele', async () => {
    await abrir()
    const dialogo = screen.getByRole('dialog', { name: 'Novo lançamento' })
    expect(dialogo).toHaveAttribute('aria-modal', 'true')
    expect(dialogo.contains(document.activeElement)).toBe(true)
  })

  it.each([
    ['Esc', async (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ['o x', async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Fechar' }))],
    ['o véu', async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByTestId('veu'))],
  ])('fecha com %s e devolve o foco a quem abriu', async (_nome, fechar) => {
    const user = await abrir()
    await fechar(user)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir' })).toHaveFocus()
  })

  it('clicar dentro da folha não fecha', async () => {
    const user = await abrir()
    await user.click(screen.getByRole('button', { name: 'Dentro' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
