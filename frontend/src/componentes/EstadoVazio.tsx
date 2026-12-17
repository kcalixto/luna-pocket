import { Plus } from 'lucide-react'
import { nomeMes } from '../mes'

type Props = { mes: string; onNovo: () => void }

// Mês sem lançamentos (tela não desenhada: frase curta + botão "+").
export default function EstadoVazio({ mes, onNovo }: Props) {
  return (
    <div className="estado-vazio">
      <p className="estado-vazio-frase">Nada lançado em {nomeMes(mes)}.</p>
      <p className="estado-vazio-dica">Toque no + para lançar.</p>
      <button type="button" className="botao-mais botao-mais-menor" aria-label="Novo lançamento" onClick={onNovo}>
        <Plus size={24} strokeWidth={2.4} aria-hidden="true" />
      </button>
    </div>
  )
}
