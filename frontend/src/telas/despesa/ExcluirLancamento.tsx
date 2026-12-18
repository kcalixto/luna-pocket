import { type Alcance, type Lancamento, type Tipo, excluirDespesa } from '../../api/despesas'
import { excluirReceita } from '../../api/receitas'
import DialogoAlcance from './DialogoAlcance'
import { mensagemErro, opcoesExclusao, subtituloExclusao } from './textos'

type Props = {
  tipo?: Tipo // despesa (padrão) ou receita (feature 10)
  lancamento: Lancamento & { reservation?: unknown }
  onExcluida: () => void
  onDesatualizada?: () => void // 409/404: a lista de trás recarrega
  onFechar: () => void
}

// Excluir “Streaming”? (Alcance.png). Na fixa e na parcelada, pergunta o
// alcance; na única, só confirma. Despesa separada ou paga: o dinheiro volta
// ao saldo por estorno (o backend lança). Receita não tem estado: "esta e as
// próximas" leva todas, e nunca há nota de saldo.
export default function ExcluirLancamento({ tipo = 'despesa', lancamento: l, onExcluida, onDesatualizada, onFechar }: Props) {
  async function enviar(alcance: Alcance | undefined): Promise<string | null> {
    const r = tipo === 'receita' ? await excluirReceita(l.id, alcance) : await excluirDespesa(l.id, alcance)
    if (r.ok) {
      onExcluida()
      return null
    }
    if (r.erro === 'conflito' || r.erro === 'not_found') onDesatualizada?.()
    return mensagemErro(r.erro, 'excluir', tipo)
  }

  return (
    <DialogoAlcance
      titulo={`Excluir “${l.name}”?`}
      subtitulo={subtituloExclusao(l, tipo)}
      opcoes={opcoesExclusao(l, tipo)}
      nota={l.reservation ? 'Ela já foi separada: o que foi separado e pago volta para o saldo.' : undefined}
      rotulo="Excluir"
      perigo
      enviar={enviar}
      onFechar={onFechar}
    />
  )
}
