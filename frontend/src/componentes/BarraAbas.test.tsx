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

  it.each([
    ['/', 'Home'],
    ['/despesas', 'Home'],
    ['/gestao', 'Gestão'],
    ['/gestao/despesas', 'Gestão'],
    ['/gestao/historico', 'Gestão'],
    ['/graficos', 'Gráficos'],
  ])('em %s a aba acesa é %s (a tela de Despesas, feature 23, é da aba de onde veio)', (rota, aba) => {
    render(
      <MemoryRouter initialEntries={[rota]}>
        <BarraAbas onNovo={() => {}} />
      </MemoryRouter>,
    )
    const acesas = screen.getAllByRole('link').filter((l) => l.getAttribute('aria-current') === 'page')
    expect(acesas.map((l) => l.textContent)).toEqual([aba])
  })
})
