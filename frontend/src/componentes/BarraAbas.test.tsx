import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import BarraAbas from './BarraAbas'

describe('BarraAbas', () => {
  it('o "+" some com semMais (a barra da seleção da Home, feature 22); as abas ficam', () => {
    const { rerender } = render(
      <MemoryRouter>
        <BarraAbas onNovo={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('button', { name: 'Novo lançamento' })).toBeInTheDocument()
    rerender(
      <MemoryRouter>
        <BarraAbas onNovo={() => {}} semMais />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('button', { name: 'Novo lançamento' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link')).toHaveLength(4)
  })
})
