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
  const [criando, setCriando] = useState(false)
  // fechada com o salvar em curso, a resposta atrasada não pode trocar a
  // categoria escolhida nesse meio-tempo: a nova só entra na lista
  const novaAberta = useRef(false)

  function abrirNova() {
    novaAberta.current = true
    setCriando(true)
  }
  function fecharNova() {
    novaAberta.current = false
    setCriando(false)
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
        <button type="button" className="botao-secundario botao-com-icone" onClick={abrirNova}>
          <Plus size={20} aria-hidden="true" />
          Nova categoria
        </button>
      )}
      {criando && (
        <FormCategoria
          onSalvo={(c) => {
            onCriada(c)
            if (novaAberta.current) onEscolher(c)
          }}
          onFechar={fecharNova}
        />
      )}
    </Folha>
  )
}
