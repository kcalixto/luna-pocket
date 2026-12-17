import { Pencil } from 'lucide-react'
import { useId, useState } from 'react'
import { formatarReais } from '../dinheiro'
import Calculadora from '../telas/despesa/Calculadora'

type Props = {
  rotulo: string // "Quanto separar"
  valor: number // centavos
  onMudar: (centavos: number) => void
  cor?: string // borda na cor da ação
}

// Campo de valor das folhas de ação (Separar.png): o valor grande com o
// lápis; o toque abre a Calculadora empilhada, que começa com o valor atual.
export default function CampoValor({ rotulo, valor, onMudar, cor }: Props) {
  const id = useId()
  const [calculando, setCalculando] = useState(false)
  return (
    <div className="campo-valor">
      <span id={id} className="campo-valor-rotulo">
        {rotulo}
      </span>
      <button
        type="button"
        className="campo-valor-botao"
        style={cor ? { borderColor: cor } : undefined}
        aria-labelledby={`${id} ${id}-valor`}
        onClick={() => setCalculando(true)}
      >
        <span id={`${id}-valor`}>{formatarReais(valor)}</span>
        <Pencil size={22} aria-hidden="true" />
      </button>
      {calculando && (
        <Calculadora
          valor={valor}
          subtitulo={rotulo}
          onUsar={(c) => {
            onMudar(c)
            setCalculando(false)
          }}
          onFechar={() => setCalculando(false)}
        />
      )}
    </div>
  )
}
