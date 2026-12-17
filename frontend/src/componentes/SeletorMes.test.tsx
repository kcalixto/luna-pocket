import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SeletorMes from './SeletorMes'

describe('SeletorMes', () => {
  it('mostra o mês e anda pelas setas', async () => {
    const user = userEvent.setup()
    const onMudar = vi.fn<(mes: string) => void>()
    render(<SeletorMes mes="2026-12" mesAtual="2026-12" onMudar={onMudar} />)
    expect(screen.getByRole('button', { name: /Dezembro 2026/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(onMudar).toHaveBeenLastCalledWith('2026-11')
    await user.click(screen.getByRole('button', { name: 'Próximo mês' }))
    expect(onMudar).toHaveBeenLastCalledWith('2027-01')
  })

  it('o toque no nome volta ao mês atual', async () => {
    const user = userEvent.setup()
    const onMudar = vi.fn<(mes: string) => void>()
    render(<SeletorMes mes="2027-03" mesAtual="2026-12" onMudar={onMudar} />)
    await user.click(screen.getByRole('button', { name: /Março 2027/ }))
    expect(onMudar).toHaveBeenCalledWith('2026-12')
  })
})
