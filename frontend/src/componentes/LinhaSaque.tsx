import type { User } from '../api/auth'
import type { Categoria } from '../api/categorias'
import type { SaqueConta } from '../api/despesas'
import { formatarReais } from '../dinheiro'
import Avatar from './Avatar'
import Ladrilho from './Ladrilho'

type Props = {
  saque: SaqueConta
  categoria?: Categoria
  pessoa?: User
  onAbrir: () => void // o "Editar saque"
  onRestituir: () => void
}

// Linha de saque das contas a pagar (Main.png): ladrilho tracejado com o
// selo do responsável, a etiqueta SAQUE e a descrição, a barra do devolvido,
// "R$ x de R$ y devolvidos", o que falta em verde-água e a pílula Restituir.
// Saque nunca atrasa. O corpo e a pílula são botões irmãos.
export default function LinhaSaque({ saque: s, categoria, pessoa, onAbrir, onRestituir }: Props) {
  const devolvidos = `${formatarReais(s.repaid)} de ${formatarReais(s.amount)} devolvidos`
  return (
    <div className="linha-despesa linha-saque">
      <button
        type="button"
        className="linha-despesa-corpo"
        aria-label={`${s.description}: saque, ${devolvidos}, falta ${formatarReais(s.remaining)}`}
        onClick={onAbrir}
      >
        <span className="ladrilho-com-selo ladrilho-saque">
          <Ladrilho cor={categoria?.color ?? '#8790AD'} icone={categoria?.icon ?? 'ellipsis'} borda="#5FD4C4" />
          {pessoa && <Avatar nome={pessoa.name} cor={pessoa.color} tamanho={20} rotulo={`Saque de ${pessoa.name}`} className="selo-avatar" />}
        </span>
        <span className="linha-despesa-texto">
          <span className="linha-saque-titulo">
            <span className="etiqueta-saque">SAQUE</span>
            <strong className="linha-saque-nome">{s.description}</strong>
          </span>
          <progress className="barra-devolvido" aria-label="Devolvido" value={s.repaid} max={s.amount} />
          <span className="linha-saque-meta">{devolvidos}</span>
        </span>
      </button>
      <span className="linha-despesa-lado">
        <span className="linha-saque-falta">
          <span className="linha-saque-falta-rotulo">Falta</span>
          <span className="linha-saque-falta-valor">{formatarReais(s.remaining)}</span>
        </span>
        <button type="button" className="pilula pilula-restituir" aria-label={`Restituir ${s.description}`} onClick={onRestituir}>
          Restituir
        </button>
      </span>
    </div>
  )
}
