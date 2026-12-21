import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import FolhaPeriodo from './FolhaPeriodo'

function montar(atual: { de: string; ate: string } | null = null) {
  const onEscolher = vi.fn<(p: { de: string; ate: string } | null) => void>()
  const onFechar = vi.fn<() => void>()
  render(<FolhaPeriodo mes="2026-12" atual={atual} onEscolher={onEscolher} onFechar={onFechar} />)
  return { onEscolher, onFechar, user: userEvent.setup() }
}

const de = () => screen.getByLabelText('De')
const ate = () => screen.getByLabelText('Até')
const mudar = (campo: HTMLElement, valor: string) => fireEvent.change(campo, { target: { value: valor } })

describe('FolhaPeriodo (feature 19)', () => {
  it('abre com o mês inteiro, presa ao mês', () => {
    montar()
    expect(screen.getByRole('dialog', { name: 'Período' })).toBeInTheDocument()
    for (const campo of [de(), ate()]) {
      expect(campo).toHaveAttribute('type', 'date')
      expect(campo).toHaveAttribute('min', '2026-12-01')
      expect(campo).toHaveAttribute('max', '2026-12-31')
    }
    expect(de()).toHaveValue('2026-12-01')
    expect(ate()).toHaveValue('2026-12-31')
  })

  it('abre com o período atual e aplica o novo', async () => {
    const { onEscolher, user } = montar({ de: '2026-12-01', ate: '2026-12-15' })
    expect(de()).toHaveValue('2026-12-01')
    expect(ate()).toHaveValue('2026-12-15')
    mudar(de(), '2026-12-10')
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(onEscolher).toHaveBeenCalledExactlyOnceWith({ de: '2026-12-10', ate: '2026-12-15' })
  })

  it('o mês inteiro escolhido pelos campos vale como sem período', async () => {
    const { onEscolher, user } = montar({ de: '2026-12-01', ate: '2026-12-15' })
    mudar(ate(), '2026-12-31')
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(onEscolher).toHaveBeenCalledExactlyOnceWith(null)
  })

  it('De depois de Até: aviso no campo e Aplicar desligado', () => {
    montar()
    mudar(de(), '2026-12-15')
    mudar(ate(), '2026-12-10')
    const aviso = screen.getByRole('alert')
    expect(aviso).toHaveTextContent('A data inicial vem depois da final.')
    expect(ate()).toHaveAttribute('aria-invalid', 'true')
    expect(ate()).toHaveAttribute('aria-describedby', aviso.id)
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled()
  })

  it('campo vazio ou fora do mês desliga o Aplicar', () => {
    montar()
    mudar(de(), '')
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled()
    mudar(de(), '2026-11-30')
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled()
  })

  it('"Mês inteiro" volta ao padrão; Esc fecha sem mudar', async () => {
    const { onEscolher, onFechar, user } = montar({ de: '2026-12-01', ate: '2026-12-15' })
    await user.click(screen.getByRole('button', { name: 'Mês inteiro' }))
    expect(onEscolher).toHaveBeenCalledExactlyOnceWith(null)
    onEscolher.mockClear()
    await user.keyboard('{Escape}')
    expect(onFechar).toHaveBeenCalled()
    expect(onEscolher).not.toHaveBeenCalled()
  })
})
