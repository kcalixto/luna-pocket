import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Login from './Login'

const userA = { id: 'userA', name: 'UserA', color: '#8E7CFF' }

function mockFetch(impl: () => Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>(impl)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))

async function entrar(senha: string) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Sua senha'), senha)
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  return user
}

describe('Login', () => {
  it('mostra a marca, o campo e a ajuda do handoff', () => {
    render(<Login onEntrar={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Luna' })).toBeInTheDocument()
    expect(screen.getByText('A conta conjunta da casa, em paz.')).toBeInTheDocument()
    expect(screen.getByLabelText('Sua senha')).toHaveAttribute('type', 'password')
    expect(screen.getByText('Cada um tem a sua. A senha diz quem está entrando.')).toBeInTheDocument()
  })

  it('não deixa entrar com o campo vazio', () => {
    render(<Login onEntrar={() => {}} />)
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled()
  })

  it('mostra e oculta a senha', async () => {
    render(<Login onEntrar={() => {}} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }))
    expect(screen.getByLabelText('Sua senha')).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Ocultar senha' }))
    expect(screen.getByLabelText('Sua senha')).toHaveAttribute('type', 'password')
  })

  it('entra com a senha certa', async () => {
    const fetchMock = mockFetch(() => json(200, { user: userA }))
    const onEntrar = vi.fn<(user: { id: string; name: string; color: string }) => void>()
    render(<Login onEntrar={onEntrar} />)
    await entrar('lua-cheia-1')

    expect(onEntrar).toHaveBeenCalledWith(userA)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/login',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        body: JSON.stringify({ password: 'lua-cheia-1' }),
        headers: expect.objectContaining({ 'content-type': 'application/json' }),
      }),
    )
  })

  it.each([
    ['senha errada', () => json(401, { error: 'wrong_password' }), 'Senha incorreta. Confira e tente de novo.'],
    ['muitas tentativas', () => json(429, { error: 'too_many_attempts' }), 'Muitas tentativas. Espere alguns minutos e tente de novo.'],
    ['sem conexão', () => Promise.reject(new TypeError('Failed to fetch')), 'Sem conexão. Tente de novo quando a internet voltar.'],
    ['erro do servidor', () => json(500, { error: 'internal' }), 'Não deu para entrar agora. Tente de novo.'],
    [
      'resposta que não é JSON',
      () => Promise.resolve(new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } })),
      'Não deu para entrar agora. Tente de novo.',
    ],
  ])('%s mostra o erro abaixo do campo e mantém a senha', async (_, resposta, texto) => {
    mockFetch(resposta)
    const onEntrar = vi.fn<(user: { id: string; name: string; color: string }) => void>()
    render(<Login onEntrar={onEntrar} />)
    await entrar('lua-nova')

    const erro = await screen.findByText(texto)
    const campo = screen.getByLabelText('Sua senha')
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    expect(campo).toHaveAttribute('aria-describedby', expect.stringContaining(erro.id))
    expect(campo).toHaveValue('lua-nova')
    expect(onEntrar).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
  })

  it('não manda duas vezes enquanto espera a resposta', async () => {
    const fetchMock = mockFetch(() => new Promise(() => {}))
    render(<Login onEntrar={() => {}} />)
    await entrar('lua-cheia-1')
    expect(screen.getByRole('button', { name: 'Entrando…' })).toBeDisabled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
