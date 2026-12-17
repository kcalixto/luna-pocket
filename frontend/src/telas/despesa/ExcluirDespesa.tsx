import { type Alcance, type DespesaConta, excluirDespesa } from '../../api/despesas'
import DialogoAlcance from './DialogoAlcance'
import { mensagemErro, opcoesExclusao, subtituloExclusao } from './textos'

type Props = {
  despesa: DespesaConta
  onExcluida: () => void
  onDesatualizada?: () => void // 409/404: a lista de trás recarrega
  onFechar: () => void
}

// Excluir “Streaming”? (Alcance.png). Na fixa e na parcelada, pergunta o
// alcance; na única, só confirma. Separada ou paga: o dinheiro volta ao saldo
// por estorno (o backend lança).
export default function ExcluirDespesa({ despesa: d, onExcluida, onDesatualizada, onFechar }: Props) {
  async function enviar(alcance: Alcance | undefined): Promise<string | null> {
    const r = await excluirDespesa(d.id, alcance)
    if (r.ok) {
      onExcluida()
      return null
    }
    if (r.erro === 'conflito' || r.erro === 'not_found') onDesatualizada?.()
    return mensagemErro(r.erro, 'excluir')
  }

  return (
    <DialogoAlcance
      titulo={`Excluir “${d.name}”?`}
      subtitulo={subtituloExclusao(d)}
      opcoes={opcoesExclusao(d)}
      nota={d.reservation ? 'Ela já foi separada: o que foi separado e pago volta para o saldo.' : undefined}
      rotulo="Excluir"
      perigo
      enviar={enviar}
      onFechar={onFechar}
    />
  )
}
