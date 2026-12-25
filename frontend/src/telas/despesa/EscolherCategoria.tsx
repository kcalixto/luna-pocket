import { Check, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import type { Categoria } from '../../api/categorias'
import { ordenar } from '../../categorias/ordem'
import Folha from '../../componentes/Folha'
import Ladrilho from '../../componentes/Ladrilho'
import FormCategoria from '../ajustes/FormCategoria'

type Props = {
  categorias: Categoria[] | null | undefined // undefined = carregando, null = falhou
  atual: string
  onEscolher: (c: Categoria) => void
  onCriada: (c: Categoria) => void // quem guarda a lista acrescenta a nova
  onTentarDeNovo: () => void
  onFechar: () => void
}

// Seletor de categoria do formulário (não desenhado: segue a lista de
// categorias de Ajustes). Folha empilhada sobre o formulário. "Nova categoria"
// abre por cima o mesmo formulário de Ajustes; salvar já escolhe a nova
// (feature 24).
export default function EscolherCategoria({ categorias, atual, onEscolher, onCriada, onTentarDeNovo, onFechar }: Props) {
  // cada abertura de "Nova categoria" tem a sua marca (null = fechada). Fechada
  // (ou reaberta) com o salvar em curso, a resposta atrasada não troca a
  // categoria escolhida nem fecha a que está sendo digitada: só entra na lista
  const [nova, setNova] = useState<symbol | null>(null)
  const novaAberta = useRef<symbol | null>(null)

  function mudarNova(marca: symbol | null) {
    novaAberta.current = marca
    setNova(marca)
  }

  return (
    <Folha titulo="Escolher categoria" onFechar={onFechar}>
      {categorias === undefined && (
        <output className="esqueletos" aria-label="Carregando">
          <span className="esqueleto esqueleto-lista" />
        </output>
      )}
      {categorias === null && (
        <div className="aviso-erro" role="alert">
          <p>Não deu para carregar as categorias.</p>
          <button type="button" className="botao-contorno" onClick={onTentarDeNovo}>
            Tentar de novo
          </button>
        </div>
      )}
      {categorias?.length === 0 && <p className="campo-ajuda">Nenhuma categoria ainda.</p>}
      {categorias && categorias.length > 0 && (
        <ul className="lista-categorias">
          {ordenar(categorias).map((c) => (
            <li key={c.id}>
              <button type="button" className="linha-categoria" aria-pressed={c.id === atual} onClick={() => onEscolher(c)}>
                <Ladrilho cor={c.color} icone={c.icon} />
                <span className="linha-categoria-texto">
                  <strong>{c.name}</strong>
                </span>
                {c.id === atual && <Check size={20} className="linha-categoria-marca" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {categorias && (
        <button type="button" className="botao-contorno" onClick={() => mudarNova(Symbol('nova'))}>
          <Plus size={20} aria-hidden="true" />
          Nova categoria
        </button>
      )}
      {nova && (
        <FormCategoria
          onSalvo={(c) => {
            onCriada(c)
            if (novaAberta.current === nova) onEscolher(c)
          }}
          onFechar={() => mudarNova(null)}
        />
      )}
    </Folha>
  )
}
