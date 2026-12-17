import { Eye, EyeOff } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { type LoginFailure, type User, login } from '../api/auth'

// Textos do erro: a tela não foi desenhada (06-decisoes.md); seguem a voz do
// handoff e estão registrados na spec da feature 03.
const ERRO: Record<LoginFailure, string> = {
  wrong_password: 'Senha incorreta. Confira e tente de novo.',
  too_many_attempts: 'Muitas tentativas. Espere alguns minutos e tente de novo.',
  offline: 'Sem conexão. Tente de novo quando a internet voltar.',
  server: 'Não deu para entrar agora. Tente de novo.',
}

// aviso: erro vindo de fora (o login passou, mas o /api/me logo depois falhou)
type Props = { onEntrar: (user: User) => void; aviso?: LoginFailure }

export default function Login({ onEntrar, aviso }: Props) {
  const [senha, setSenha] = useState('')
  const [visivel, setVisivel] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<LoginFailure | null>(aviso ?? null)
  const ajudaId = useId()
  const erroId = useId()

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!senha || enviando) return
    setEnviando(true)
    setErro(null)
    try {
      const r = await login(senha)
      if (r.ok) onEntrar(r.user)
      else setErro(r.reason)
    } catch {
      setErro('server')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="app-coluna tela-login">
      <div className="login-marca">
        {/* ícone moon do Lucide preenchido com a cor lua (03-design-system.md) */}
        <img className="marca-lua" src="/lua.svg" alt="" width="120" height="120" />
        <h1 className="marca-nome">Luna</h1>
        <p className="marca-frase">A conta conjunta da casa, em paz.</p>
      </div>

      <form className="login-form" onSubmit={enviar} noValidate>
        <label htmlFor="senha" className="campo-rotulo">
          Sua senha
        </label>
        <div className="campo-senha">
          <input
            id="senha"
            type={visivel ? 'text' : 'password'}
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            aria-invalid={erro ? 'true' : 'false'}
            aria-describedby={erro ? `${erroId} ${ajudaId}` : ajudaId}
          />
          <button
            type="button"
            className="campo-senha-olho"
            aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
            onClick={() => setVisivel((v) => !v)}
          >
            {visivel ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          </button>
        </div>
        {erro && (
          <p id={erroId} className="campo-erro" role="alert">
            {ERRO[erro]}
          </p>
        )}
        <p id={ajudaId} className="campo-ajuda">
          Cada um tem a sua. A senha diz quem está entrando.
        </p>
        <button type="submit" className="botao-primario" disabled={!senha || enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  )
}
