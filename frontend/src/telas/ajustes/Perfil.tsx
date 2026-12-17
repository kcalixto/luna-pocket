import { Check, Info } from 'lucide-react'
import { type FormEvent, useId, useRef, useState } from 'react'
import { salvarPerfil, type User } from '../../api/auth'
import Avatar from '../../componentes/Avatar'
import { CORES_PERFIL, nomeDaCorPerfil } from '../../perfil/cores'

type Props = {
  eu: User
  outro?: User
  onSalvo: (u: User) => void
}

const SEM_NOME = 'Dê um nome para você.'

// "Meu perfil" de Ajustes. O nome é a seed do animal e a cor pinta o fundo:
// o avatar segue o rascunho ao vivo, e Salvar só aparece quando algo mudou.
export default function Perfil({ eu, outro, onSalvo }: Props) {
  const [nome, setNome] = useState(eu.name)
  const [cor, setCor] = useState(eu.color)
  const [base, setBase] = useState(eu)
  const [erro, setErro] = useState('')
  const [nomeInvalido, setNomeInvalido] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const tituloId = useId()
  const nomeId = useId()
  const dicaId = useId()
  const erroId = useId()
  const nomeRef = useRef<HTMLInputElement>(null)

  const limpo = nome.trim()
  // o usuário mudou por fora (o /api/me da retomada, vindo de outro
  // aparelho): sem rascunho, o cartão acompanha; com rascunho, mantém
  if (eu !== base) {
    setBase(eu)
    if (limpo === base.name && cor === base.color) {
      setNome(eu.name)
      setCor(eu.color)
    }
  }
  const mudou = limpo !== eu.name || cor !== eu.color
  // mexer no nome ou na cor tira o aviso: ele falava do que foi enviado
  function limparErro() {
    setErro('')
    setNomeInvalido(false)
  }
  const exibido = limpo || eu.name

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (salvando || !mudou) return
    if (limpo === '') {
      setErro(SEM_NOME)
      setNomeInvalido(true)
      return
    }
    setSalvando(true)
    setErro('')
    setNomeInvalido(false)
    const r = await salvarPerfil({ name: limpo, color: cor })
    setSalvando(false)
    if (r.ok) {
      setNome(r.user.name)
      setCor(r.user.color)
      onSalvo(r.user)
      // o Salvar some: o foco volta para o campo em vez de cair no body
      nomeRef.current?.focus()
      return
    }
    setNomeInvalido(r.erro !== 'falha')
    if (r.erro === 'name_taken') setErro(`Esse é o nome de ${outro?.name ?? 'outra pessoa'}.`)
    else if (r.erro === 'invalid_name') setErro('Até 40 letras.')
    else setErro('Não deu para salvar. Tente de novo.')
  }

  return (
    <section className="ajustes-secao" aria-labelledby={tituloId}>
      <header className="secao-cabecalho">
        <h2 id={tituloId} className="secao-titulo">
          Meu perfil
        </h2>
      </header>
      <form className="cartao-perfil" onSubmit={salvar} noValidate>
        <div className="perfil-topo">
          <Avatar nome={exibido} cor={cor} tamanho={64} decorativo className="avatar-perfil" />
          <div className="perfil-topo-texto">
            <strong>{exibido}</strong>
            <span>O animal vem do nome. A cor pinta o fundo.</span>
          </div>
        </div>

        <div className="campo">
          <label className="campo-rotulo" htmlFor={nomeId}>
            Nome
          </label>
          <input
            ref={nomeRef}
            id={nomeId}
            className="campo-texto"
            value={nome}
            maxLength={40}
            autoComplete="off"
            aria-invalid={nomeInvalido}
            aria-describedby={nomeInvalido ? `${dicaId} ${erroId}` : dicaId}
            onChange={(e) => {
              setNome(e.target.value)
              limparErro()
            }}
          />
          <span id={dicaId} className="perfil-dica">
            <Info size={14} aria-hidden="true" />
            Mudar o nome troca o animal do avatar, de propósito.
          </span>
          {erro && nomeInvalido && (
            <p id={erroId} className="campo-erro" role="alert">
              {erro}
            </p>
          )}
        </div>

        <fieldset className="campo">
          <legend className="campo-rotulo">Cor</legend>
          <div className="grade-cores">
            {CORES_PERFIL.map((c) => (
              <label key={c} className="opcao-cor" style={{ background: c }}>
                <input type="radio" name="cor-perfil" className="visualmente-oculto" value={c} checked={cor === c} onChange={() => {
                    setCor(c)
                    limparErro()
                  }}
                  aria-label={nomeDaCorPerfil(c)} />
                {cor === c && <Check size={22} strokeWidth={3} aria-hidden="true" />}
              </label>
            ))}
          </div>
          <span className="perfil-dica">Vocês dois podem usar a mesma cor.</span>
        </fieldset>

        {mudou && (
          <button type="submit" className="botao-primario" disabled={salvando}>
            Salvar
          </button>
        )}
        {erro && !nomeInvalido && (
          <p className="campo-erro" role="alert">
            {erro}
          </p>
        )}
      </form>
    </section>
  )
}
