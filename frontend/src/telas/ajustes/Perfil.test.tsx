import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { User } from '../../api/auth'
import { json, mockApi } from '../../test-api'
import Perfil from './Perfil'

const userA = { id: 'userA', name: 'UserA', color: '#8E7CFF' }
const userB = { id: 'userB', name: 'UserB', color: '#F28DB2' }

// faz o papel do App: guarda o usuário salvo e devolve para o cartão
function abrir(onSalvo = vi.fn<(u: User) => void>()) {
  function Dono() {
    const [eu, setEu] = useState(userA)
    return (
      <Perfil
        eu={eu}
        outro={userB}
        onSalvo={(u) => {
          onSalvo(u)
          setEu(u)
        }}
      />
    )
  }
  render(<Dono />)
  return onSalvo
}

const cartao = () => screen.getByRole('region', { name: 'Meu perfil' })
// decorativo (o nome está escrito ao lado): achado pela classe, não pelo papel
const avatarSrc = () => cartao().querySelector('img.avatar-perfil')?.getAttribute('src')

describe('Ajustes: Meu perfil', () => {
  it('mostra nome, avatar, a cor marcada e os textos do handoff, sem Salvar', () => {
    abrir()
    expect(within(cartao()).getByText('UserA', { selector: 'strong' })).toBeInTheDocument()
    expect(within(cartao()).getByText('O animal vem do nome. A cor pinta o fundo.')).toBeInTheDocument()
    expect(within(cartao()).getByText('Mudar o nome troca o animal do avatar, de propósito.')).toBeInTheDocument()
    expect(within(cartao()).getByText('Vocês dois podem usar a mesma cor.')).toBeInTheDocument()
    expect(within(cartao()).getByLabelText('Nome')).toHaveValue('UserA')
    expect(within(cartao()).getByRole('radio', { name: 'Lavanda' })).toBeChecked()
    expect(within(cartao()).getAllByRole('radio')).toHaveLength(8)
    expect(within(cartao()).queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
  })

  it('o avatar e o nome mudam ao vivo; Salvar só aparece com mudança', async () => {
    abrir()
    const user = userEvent.setup()
    const antes = avatarSrc()
    const nome = within(cartao()).getByLabelText('Nome')
    await user.clear(nome)
    await user.type(nome, 'Lua')
    expect(within(cartao()).getByText('Lua', { selector: 'strong' })).toBeInTheDocument()
    expect(avatarSrc()).not.toBe(antes)
    expect(within(cartao()).getByRole('button', { name: 'Salvar' })).toBeInTheDocument()

    // voltar ao nome salvo (com espaços nas pontas) esconde o Salvar
    await user.clear(nome)
    await user.type(nome, ' UserA ')
    expect(within(cartao()).queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
    expect(avatarSrc()).toBe(antes)

    await user.click(within(cartao()).getByRole('radio', { name: 'Verde-água' }))
    expect(avatarSrc()).not.toBe(antes)
    expect(within(cartao()).getByRole('button', { name: 'Salvar' })).toBeInTheDocument()
  })

  it('salva, avisa o App e o Salvar some', async () => {
    const lua = { id: 'userA', name: 'Lua', color: '#5FD4C4' }
    const fetchMock = mockApi({ 'PUT /api/me': () => json(200, { user: lua }) })
    const onSalvo = abrir()
    const user = userEvent.setup()
    const nome = within(cartao()).getByLabelText('Nome')
    await user.clear(nome)
    await user.type(nome, '  Lua ')
    await user.click(within(cartao()).getByRole('radio', { name: 'Verde-água' }))
    await user.click(within(cartao()).getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(onSalvo).toHaveBeenCalledWith(lua))
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual({ name: 'Lua', color: '#5FD4C4' })
    expect(within(cartao()).queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
    // o botão sumiu: o foco não cai no body
    expect(nome).toHaveFocus()
  })

  it('nome vazio avisa sem chamar a API', async () => {
    mockApi({})
    abrir()
    const user = userEvent.setup()
    const nome = within(cartao()).getByLabelText('Nome')
    await user.clear(nome)
    await user.type(nome, '   ')
    await user.click(within(cartao()).getByRole('button', { name: 'Salvar' }))
    expect(within(cartao()).getByRole('alert')).toHaveTextContent('Dê um nome para você.')
    expect(nome).toHaveAttribute('aria-invalid', 'true')
  })

  it.each([
    [409, 'name_taken', 'Esse é o nome de UserB.'],
    [400, 'invalid_name', 'Até 40 letras.'],
    [500, 'internal', 'Não deu para salvar. Tente de novo.'],
  ])('%i %s aparece inline', async (status, error, texto) => {
    mockApi({ 'PUT /api/me': () => json(status, { error }) })
    const onSalvo = abrir()
    const user = userEvent.setup()
    const nome = within(cartao()).getByLabelText('Nome')
    await user.clear(nome)
    await user.type(nome, 'userb')
    await user.click(within(cartao()).getByRole('button', { name: 'Salvar' }))
    expect(await within(cartao()).findByRole('alert')).toHaveTextContent(texto)
    expect(onSalvo).not.toHaveBeenCalled()
    expect(within(cartao()).getByRole('button', { name: 'Salvar' })).toBeEnabled()
  })

  it('o erro do nome fica junto do campo e some quando a pessoa mexe', async () => {
    mockApi({ 'PUT /api/me': () => json(409, { error: 'name_taken' }) })
    abrir()
    const user = userEvent.setup()
    const nome = within(cartao()).getByLabelText('Nome')
    await user.clear(nome)
    await user.type(nome, 'userb')
    await user.click(within(cartao()).getByRole('button', { name: 'Salvar' }))
    const alerta = await within(cartao()).findByRole('alert')
    expect(nome.closest('.campo')).toContainElement(alerta)

    // desfaz: o Salvar some e o aviso não pode ficar preso na tela
    await user.clear(nome)
    await user.type(nome, 'UserA')
    expect(within(cartao()).queryByRole('alert')).not.toBeInTheDocument()
    expect(nome).toHaveAttribute('aria-invalid', 'false')
  })

  it('a falha fica junto do botão e some ao trocar a cor', async () => {
    mockApi({ 'PUT /api/me': () => json(500, { error: 'internal' }) })
    abrir()
    const user = userEvent.setup()
    await user.click(within(cartao()).getByRole('radio', { name: 'Azul' }))
    await user.click(within(cartao()).getByRole('button', { name: 'Salvar' }))
    const alerta = await within(cartao()).findByRole('alert')
    expect(within(cartao()).getByLabelText('Nome').closest('.campo')).not.toContainElement(alerta)
    await user.click(within(cartao()).getByRole('radio', { name: 'Lavanda' }))
    expect(within(cartao()).queryByRole('alert')).not.toBeInTheDocument()
  })
})
