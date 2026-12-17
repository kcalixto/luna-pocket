import { ChevronRight, Plus } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { contagem } from '../../categorias/contagem'
import Ladrilho from '../../componentes/Ladrilho'
import ExcluirCategoria from './ExcluirCategoria'
import FormCategoria from './FormCategoria'

type Aberta = { tipo: 'nova' } | { tipo: 'editar'; id: string } | { tipo: 'excluir'; id: string } | null

const porNome = new Intl.Collator('pt-BR', { sensitivity: 'base' })
const ordenar = (l: Categoria[]) => [...l].sort((a, b) => porNome.compare(a.name, b.name))

// Seção "Categorias · N" de Ajustes: lista, nova, edição e exclusão guiada.
export default function Categorias() {
  const [lista, setLista] = useState<Categoria[] | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [aberta, setAberta] = useState<Aberta>(null)
  const tituloId = useId()
  const novaRef = useRef<HTMLButtonElement>(null)

  // true se recarregou (a folha de excluir depende da contagem nova)
  const carregar = useCallback(async () => {
    const l = await listarCategorias()
    if (l) setLista(ordenar(l))
    setFalhou(l === null)
    return l !== null
  }, [])

  useEffect(() => {
    let viva = true
    listarCategorias().then((l) => {
      if (!viva) return
      if (l) setLista(ordenar(l))
      setFalhou(l === null)
    })
    return () => {
      viva = false
    }
  }, [])

  const atual = aberta && aberta.tipo !== 'nova' ? lista?.find((c) => c.id === aberta.id) : undefined
  const fechar = () => setAberta(null)
  async function salvo() {
    setAberta(null)
    await carregar()
  }
  // a linha que abriu a folha sumiu: o foco volta para "Nova", não para o body
  async function excluida() {
    await salvo()
    novaRef.current?.focus()
  }

  return (
    <section className="ajustes-secao" aria-labelledby={tituloId}>
      <header className="secao-cabecalho">
        <h2 id={tituloId} className="secao-titulo">
          Categorias
          {lista && (
            <>
              {' '}
              <span className="secao-contagem">· {lista.length}</span>
            </>
          )}
        </h2>
        <button ref={novaRef} type="button" className="botao-nova" aria-label="Nova categoria" onClick={() => setAberta({ tipo: 'nova' })}>
          <Plus size={18} aria-hidden="true" />
          Nova
        </button>
      </header>

      {falhou && (
        <div className="aviso-erro" role="alert">
          <p>Não deu para carregar as categorias.</p>
          <button type="button" className="botao-contorno" onClick={() => void carregar()}>
            Tentar de novo
          </button>
        </div>
      )}
      {!lista && !falhou && <output className="esqueleto esqueleto-lista" aria-label="Carregando categorias" />}
      {lista && lista.length > 0 && (
        <ul className="lista-categorias">
          {lista.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="linha-categoria"
                aria-label={`${c.name}, ${contagem(c.count)}`}
                onClick={() => setAberta({ tipo: 'editar', id: c.id })}
              >
                <Ladrilho cor={c.color} icone={c.icon} />
                <span className="linha-categoria-texto">
                  <strong>{c.name}</strong>
                  <span>{contagem(c.count)}</span>
                </span>
                <ChevronRight size={20} className="linha-categoria-seta" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {aberta?.tipo === 'nova' && <FormCategoria onSalvo={salvo} onFechar={fechar} />}
      {aberta?.tipo === 'editar' && atual && (
        <FormCategoria categoria={atual} onSalvo={salvo} onExcluir={() => setAberta({ tipo: 'excluir', id: atual.id })} onFechar={fechar} />
      )}
      {aberta?.tipo === 'excluir' && atual && (
        <ExcluirCategoria
          categoria={atual}
          outras={(lista ?? []).filter((c) => c.id !== atual.id)}
          onMudou={carregar}
          onExcluida={excluida}
          onFechar={fechar}
        />
      )}
    </section>
  )
}
