import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import EstadoVazio from './EstadoVazio'

describe('EstadoVazio', () => {
  it('frase curta com o mês e o "+" para lançar', async () => {
    const onNovo = vi.fn<() => void>()
    render(<EstadoVazio mes="2026-12" onNovo={onNovo} />)
    expect(screen.getByText('Nada lançado em dezembro.')).toBeInTheDocument()
    expect(screen.getByText('Toque no + para lançar.')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Novo lançamento' }))
    expect(onNovo).toHaveBeenCalledOnce()
  })
})
