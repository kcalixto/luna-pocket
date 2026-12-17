import type { DespesaConta, ErroAcao } from '../../api/despesas'
import { dataCurta, formatarReais } from '../../dinheiro'
import { mesDe, nomeMes } from '../../mes'
import type { OpcaoAlcance } from './DialogoAlcance'

// "Sofá · 3/10" na parcela
export function nomeComParcela(d: DespesaConta): string {
  return d.installment ? `${d.name} · ${d.installment.n}/${d.installment.of}` : d.name
}

// Subtítulo das folhas de ação (Separar.png): "Luz · vence 10/12 · atrasada"
export function subtituloConta(d: DespesaConta): string {
  return `${nomeComParcela(d)} · vence ${dataCurta(d.date)}${d.overdue ? ' · atrasada' : ''}`
}

// verbo: "separar", "pagar", "desfazer", "salvar" ou "excluir"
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

const capitalizar = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`

// Subtítulo do "Excluir “X”?": "Despesa fixa · R$ 55,90 todo dia 18."
export function subtituloExclusao(d: DespesaConta): string {
  const valor = formatarReais(d.amount)
  if (d.frequency === 'fixed') return `Despesa fixa · ${valor} todo dia ${Number(d.date.slice(8, 10))}.`
  if (d.installment) return `Parcela ${d.installment.n}/${d.installment.of} · ${valor}.`
  return `Despesa única · ${valor}.`
}

export function opcoesExclusao(d: DespesaConta): OpcaoAlcance[] | undefined {
  if (d.frequency === 'single') return undefined
  return [
    { valor: 'only_this', nome: 'Só esta ocorrência' },
    {
      valor: 'this_and_following',
      nome: 'Esta e todas as próximas não finalizadas',
      explicacao: 'Apaga as próximas que ainda estão pendentes. Separadas e pagas ficam.',
    },
  ]
}

// "“Streaming” é uma despesa fixa. Onde aplicar a mudança?"
export function subtituloEdicao(d: DespesaConta): string {
  return `“${d.name}” é uma despesa ${d.frequency === 'fixed' ? 'fixa' : 'parcelada'}. Onde aplicar a mudança?`
}

export function opcoesEdicao(d: DespesaConta): OpcaoAlcance[] {
  if (d.installment) {
    const parcela = `${d.installment.n}/${d.installment.of}`
    return [
      { valor: 'only_this', nome: 'Só esta', explicacao: `Muda apenas a parcela ${parcela}.` },
      { valor: 'this_and_following', nome: 'Esta e as próximas', explicacao: `Da parcela ${parcela} em diante. As anteriores ficam como estão.` },
    ]
  }
  const mes = nomeMes(mesDe(d.date))
  return [
    { valor: 'only_this', nome: 'Só esta', explicacao: `Muda apenas ${mes}/${d.date.slice(0, 4)}.` },
    { valor: 'this_and_following', nome: 'Esta e as próximas', explicacao: `${capitalizar(mes)} em diante. As anteriores ficam como estão.` },
  ]
}
