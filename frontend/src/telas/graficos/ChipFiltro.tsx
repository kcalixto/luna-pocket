import { ChevronDown } from 'lucide-react'

type Props = { rotulo: string; valor: string; ativo: boolean; onAbrir: () => void }

// Chip de filtro (03-design-system.md): "Rótulo Valor ▾"; ativo com fundo e borda luar
export default function ChipFiltro({ rotulo, valor, ativo, onAbrir }: Props) {
  return (
    <button type="button" className={ativo ? 'chip-filtro ativo' : 'chip-filtro'} aria-label={`${rotulo} ${valor}`} aria-haspopup="dialog" onClick={onAbrir}>
      <span className="chip-filtro-rotulo">{rotulo}</span>
      <strong className="chip-filtro-valor">{valor}</strong>
      <ChevronDown size={18} aria-hidden="true" />
    </button>
  )
}
