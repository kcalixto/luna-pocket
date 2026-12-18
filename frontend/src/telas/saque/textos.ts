import type { Categoria } from '../../api/categorias'
import type { ErroSaque, Saque } from '../../api/saques'
import { dataCurta, formatarReais } from '../../dinheiro'

// "Farmácia · Saúde · 02/12" (Restituir.png)
export function subtituloSaque(s: Saque, categoria?: Categoria): string {
  return [s.description, categoria?.name, dataCurta(s.date)].filter(Boolean).join(' · ')
}

// verbo: "restituir", "desfazer", "salvar" ou "excluir"
export function mensagemSaque(erro: ErroSaque, verbo: string, s: Saque): string {
  switch (erro) {
    case 'conflito':
      return 'Esse saque mudou enquanto você olhava. Feche e abra de novo.'
    case 'not_found':
      return 'Esse saque não existe mais.'
    case 'not_responsible':
      return 'Só quem fez o saque pode mexer nele.'
    case 'exceeds_remaining':
      return `Esse valor passa do que falta devolver (${formatarReais(s.remaining)}).`
    case 'below_repaid':
      return `O valor não pode ficar abaixo do já devolvido (${formatarReais(s.repaid)}).`
    case 'nothing_to_undo':
      return 'Não há restituição para desfazer.'
    case 'invalid_amount':
      return 'Digite o valor.'
    default:
      return `Não deu para ${verbo}. Tente de novo.`
  }
}

// o que pede para a lista de trás recarregar
export const desatualizou = (erro: ErroSaque) => erro === 'conflito' || erro === 'not_found' || erro === 'exceeds_remaining' || erro === 'nothing_to_undo'
