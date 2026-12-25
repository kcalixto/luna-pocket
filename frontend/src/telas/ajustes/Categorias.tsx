import { ChevronRight, Plus } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { contagem } from '../../categorias/contagem'
import { ordenar } from '../../categorias/ordem'
import Ladrilho from '../../componentes/Ladrilho'
import ExcluirCategoria from './ExcluirCategoria'
import FormCategoria from './FormCategoria'

type Aberta = { tipo: 'nova' } | { tipo: 'editar'; id: string } | { tipo: 'excluir'; id: string } | null

// Seção "Categorias · N" de Ajustes: lista, nova, edição e exclusão guiada.
// versao: sobe quando algo muda por fora (o "+" criou uma categoria ou lançou,
// a conexão voltou)
export default function Categorias({ versao }: { versao: number }) {
  const [lista, setLista] = useState<Categoria[] | null>(null)
  // a versão da última leitura, se ela falhou
  const [falhouEm, setFalhouEm] = useState<number | null>(null)
  const falhou = falhouEm !== null
  const [aberta, setAberta] = useState<Aberta>(null)
  const tituloId = useId()
  const novaRef = useRef<HTMLButtonElement>(null)

  // a leitura mais nova: só ela escreve na tela, mesmo que chegue antes de
  // uma mais velha (a da versao concorre com a que a própria tela pede)
  const leitura = useRef<Promise<boolean> | null>(null)

  // true se recarregou (a folha de excluir depende da contagem nova);
  // ultrapassada por outra leitura, responde o que a outra responder
  const carregar = useCallback(() => {
    const esta: Promise<boolean> = listarCategorias().then((l) => {
      if (leitura.current !== esta) return leitura.current ?? false
      if (l) setLista(ordenar(l))
      setFalhouEm(l === null ? versao : null)
      return l !== null
    })
    leitura.current = esta
    return esta
  }, [versao])

  useEffect(() => {
    void carregar()
    return () => {
      leitura.current = null
    }
  }, [carregar])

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
