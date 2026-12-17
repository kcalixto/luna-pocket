import { Check } from 'lucide-react'
import type { Categoria } from '../../api/categorias'
import Folha from '../../componentes/Folha'
import Ladrilho from '../../componentes/Ladrilho'

type Props = {
  categorias: Categoria[] | null | undefined // undefined = carregando, null = falhou
  atual: string
  onEscolher: (c: Categoria) => void
  onTentarDeNovo: () => void
  onFechar: () => void
}

// Seletor de categoria do formulário (não desenhado: segue a lista de
// categorias de Ajustes). Folha empilhada sobre o formulário.
export default function EscolherCategoria({ categorias, atual, onEscolher, onTentarDeNovo, onFechar }: Props) {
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
      {categorias?.length === 0 && <p className="campo-ajuda">Crie uma categoria em Ajustes.</p>}
      {categorias && categorias.length > 0 && (
        <ul className="lista-categorias">
          {categorias.map((c) => (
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
    </Folha>
  )
}
