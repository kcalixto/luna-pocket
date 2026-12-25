import { Check, Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { type Categoria, criarCategoria, editarCategoria } from '../../api/categorias'
import { CORES, ICONES, nomeDaCor } from '../../categorias/opcoes'
import Folha from '../../componentes/Folha'
import Ladrilho from '../../componentes/Ladrilho'

type Props = {
  categoria?: Categoria // ausente = nova
  onSalvo: (c: Categoria) => void // como a API gravou
  onExcluir?: () => void
  onFechar: () => void
}

const SEM_NOME = 'Dê um nome para a categoria.'

// Nova e Editar categoria (não desenhadas: seguem o perfil da captura de
// Ajustes, com cores em círculos e a prévia do ladrilho ao vivo).
export default function FormCategoria({ categoria, onSalvo, onExcluir, onFechar }: Props) {
  const [nome, setNome] = useState(categoria?.name ?? '')
  const [cor, setCor] = useState(categoria?.color ?? CORES[0] ?? '')
  const [icone, setIcone] = useState(categoria?.icon ?? ICONES[0]?.nome ?? '')
  const [erro, setErro] = useState('')
  const [nomeInvalido, setNomeInvalido] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const nomeId = useId()
  const erroId = useId()

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (salvando) return
    if (nome.trim() === '') {
      setErro(SEM_NOME)
      setNomeInvalido(true)
      return
    }
    setSalvando(true)
    setErro('')
    setNomeInvalido(false)
    const dados = { name: nome.trim(), color: cor, icon: icone }
    const r = categoria ? await editarCategoria(categoria.id, dados) : await criarCategoria(dados)
    setSalvando(false)
    if (r.ok) {
      onSalvo({ ...r.valor, count: categoria?.count ?? 0 })
      return
    }
    setNomeInvalido(r.erro === 'name_taken' || r.erro === 'invalid_name')
    if (r.erro === 'name_taken') setErro('Já existe uma categoria com esse nome.')
    else if (r.erro === 'invalid_name') setErro(SEM_NOME)
    else setErro('Não deu para salvar. Tente de novo.')
  }

  return (
    <Folha titulo={categoria ? 'Editar categoria' : 'Nova categoria'} onFechar={onFechar}>
      <form className="form-categoria" onSubmit={salvar} noValidate>
        <div className="previa-categoria" data-testid="previa" aria-hidden="true">
          <Ladrilho cor={cor} icone={icone} tamanho={56} />
          <span>{nome.trim() || 'Nova categoria'}</span>
        </div>

        <div className="campo">
          <label className="campo-rotulo" htmlFor={nomeId}>
            Nome
          </label>
          <input
            id={nomeId}
            className="campo-texto"
            value={nome}
            maxLength={40}
            autoComplete="off"
            aria-invalid={nomeInvalido}
            aria-describedby={erro ? erroId : undefined}
            onChange={(e) => setNome(e.target.value)}
          />
          {erro && (
            <p id={erroId} className="campo-erro" role="alert">
              {erro}
            </p>
          )}
        </div>

        <fieldset className="campo">
          <legend className="campo-rotulo">Cor</legend>
          <div className="grade-cores">
            {CORES.map((c) => (
              <label key={c} className="opcao-cor" style={{ background: c }}>
                <input type="radio" name="cor" className="visualmente-oculto" value={c} checked={cor === c} onChange={() => setCor(c)} aria-label={nomeDaCor(c)} />
                {cor === c && <Check size={22} strokeWidth={3} aria-hidden="true" />}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="campo">
          <legend className="campo-rotulo">Ícone</legend>
          <div className="grade-icones">
            {ICONES.map(({ nome: n, Icone, rotulo }) => (
              <label key={n} className="opcao-icone" style={icone === n ? { color: cor, borderColor: cor } : undefined}>
                <input type="radio" name="icone" className="visualmente-oculto" value={n} checked={icone === n} onChange={() => setIcone(n)} aria-label={rotulo} />
                <Icone size={22} aria-hidden="true" />
              </label>
            ))}
          </div>
        </fieldset>

        <button type="submit" className="botao-primario" disabled={salvando}>
          Salvar
        </button>
        {onExcluir && (
          <button type="button" className="botao-perigo" onClick={onExcluir}>
            <Trash2 size={18} aria-hidden="true" />
            Excluir categoria
          </button>
        )}
      </form>
    </Folha>
  )
}
