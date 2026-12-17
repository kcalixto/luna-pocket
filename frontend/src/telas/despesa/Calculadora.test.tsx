import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Calculadora from './Calculadora'

function montar(valor = 0) {
  const onUsar = vi.fn<(c: number) => void>()
  const onFechar = vi.fn<() => void>()
  render(<Calculadora valor={valor} subtitulo="Valor total da despesa" onUsar={onUsar} onFechar={onFechar} />)
  return { user: userEvent.setup(), onUsar, onFechar }
}

const tecla = (nome: string) => screen.getByRole('button', { name: nome })
const visor = () => screen.getByTestId('visor')

describe('Calculadora', () => {
  it('é a folha "Calculadora" com o subtítulo', () => {
    montar()
    expect(screen.getByRole('dialog', { name: 'Calculadora' })).toHaveTextContent('Valor total da despesa')
  })

  it('1200 + 3300 → "Usar R$ 4.500,00" devolve os centavos', async () => {
    const { user, onUsar } = montar()
    for (const t of ['1', '2', '00', 'Mais', '3', '3', '00']) await user.click(tecla(t))
    expect(visor()).toHaveTextContent('1.200 + 3.300')
    expect(visor()).toHaveTextContent('R$ 4.500,00')
    await user.click(screen.getByRole('button', { name: 'Usar R$\u00a04.500,00' }))
    expect(onUsar).toHaveBeenCalledWith(450000)
  })

  it('abre com o valor atual do campo', () => {
    montar(12345)
    expect(visor()).toHaveTextContent('123,45')
    expect(screen.getByRole('button', { name: 'Usar R$\u00a0123,45' })).toBeEnabled()
  })

  it('C limpa, apagar tira o último e = resolve', async () => {
    const { user } = montar()
    for (const t of ['9', '8']) await user.click(tecla(t))
    await user.click(tecla('Apagar'))
    expect(visor()).toHaveTextContent('R$ 9,00')
    for (const t of ['Vezes', '3', 'Igual']) await user.click(tecla(t))
    expect(visor()).toHaveTextContent('27')
    await user.click(tecla('Limpar'))
    expect(visor()).toHaveTextContent('R$ 0,00')
  })

  it('÷ 0 e resultado zero ou negativo desabilitam o Usar', async () => {
    const { user } = montar()
    expect(screen.getByRole('button', { name: /^Usar/ })).toBeDisabled()
    for (const t of ['5', 'Dividir', '0']) await user.click(tecla(t))
    expect(screen.getByRole('button', { name: /^Usar/ })).toBeDisabled()
    await user.click(tecla('Limpar'))
    for (const t of ['5', 'Menos', '8']) await user.click(tecla(t))
    expect(screen.getByRole('button', { name: /^Usar/ })).toBeDisabled()
  })

  it('aceita o teclado físico', async () => {
    const { user, onUsar } = montar()
    await user.keyboard('12,5*2{Backspace}4')
    expect(visor()).toHaveTextContent('12,5 × 4')
    expect(visor()).toHaveTextContent('R$ 50,00')
    await user.keyboard('{Enter}')
    expect(visor()).toHaveTextContent('50')
    await user.keyboard('+1')
    await user.click(screen.getByRole('button', { name: 'Usar R$\u00a051,00' }))
    expect(onUsar).toHaveBeenCalledWith(5100)
  })

  it('Enter num botão focado é o clique dele; fora dos botões, é o =', async () => {
    const { user, onFechar } = montar()
    tecla('7').focus()
    await user.keyboard('{Enter}')
    expect(visor()).toHaveTextContent('R$ 7,00')
    screen.getByRole('button', { name: 'Fechar' }).focus()
    await user.keyboard('{Enter}')
    expect(onFechar).toHaveBeenCalled()
  })

  it('abre com o foco no visor, para o Enter calcular', async () => {
    const { user } = montar()
    expect(visor()).toHaveFocus()
    await user.keyboard('2*3{Enter}')
    expect(visor()).toHaveTextContent('R$ 6,00')
  })

  it('acima de R$ 10.000.000,00 (o teto de um lançamento) o Usar fica desabilitado', async () => {
    const { user } = montar(1_000_000_000)
    expect(screen.getByRole('button', { name: 'Usar R$\u00a010.000.000,00' })).toBeEnabled()
    await user.keyboard('+1')
    expect(screen.getByRole('button', { name: /^Usar/ })).toBeDisabled()
  })

  it('Esc fecha sem usar', async () => {
    const { user, onUsar, onFechar } = montar(100)
    await user.keyboard('{Escape}')
    expect(onFechar).toHaveBeenCalled()
    expect(onUsar).not.toHaveBeenCalled()
  })
})
