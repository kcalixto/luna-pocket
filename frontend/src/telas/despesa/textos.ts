import type { DespesaConta, ErroAcao } from '../../api/despesas'
import { dataCurta } from '../../dinheiro'

// "Sofá · 3/10" na parcela
export function nomeComParcela(d: DespesaConta): string {
  return d.installment ? `${d.name} · ${d.installment.n}/${d.installment.of}` : d.name
}

// Subtítulo das folhas de ação (Separar.png): "Luz · vence 10/12 · atrasada"
export function subtituloConta(d: DespesaConta): string {
  return `${nomeComParcela(d)} · vence ${dataCurta(d.date)}${d.overdue ? ' · atrasada' : ''}`
}

// verbo: "separar", "pagar" ou "desfazer"
export function mensagemErro(erro: ErroAcao, verbo: string): string {
  switch (erro) {
    case 'conflito':
      return 'Essa despesa mudou enquanto você olhava. Feche e abra de novo.'
    case 'not_found':
      return 'Essa despesa não existe mais.'
    case 'invalid_amount':
      return 'Digite o valor.'
    default:
      return `Não deu para ${verbo}. Tente de novo.`
  }
}
