import { Check, Lock, PiggyBank } from 'lucide-react'
import type { User } from '../api/auth'
import type { Categoria } from '../api/categorias'
import type { SaqueConta } from '../api/despesas'
import { formatarReais } from '../dinheiro'
import Avatar from './Avatar'
import { MarcadorSelecao } from './LinhaDespesa'
import Ladrilho from './Ladrilho'

type Props = {
  saque: SaqueConta
  categoria?: Categoria
  pessoa?: User
  onAbrir: () => void // o "Editar saque"
  onRestituir: () => void
  // saque da outra pessoa (HomeOutro.png): só leitura, sem Restituir (e sem
  // abrir, salvo com onVer)
  soLeitura?: boolean
  // só leitura que abre a vista só leitura (a folha da categoria dos
  // Gráficos, feature 21); na Home o só leitura não abre nada
  onVer?: () => void
  // modo seleção da Home (feature 22): definida = selecionando. O toque marca
  // ou desmarca (onMarcar), também no só leitura; o marcador toma o lugar
  // da pílula e do selo
  marcada?: boolean
  onMarcar?: () => void
  // no modo seleção, a linha que não se marca (o restituído, na tela de
  // Despesas, feature 23): sem marcador, e o corpo não abre nada
  semToque?: boolean
}

// Linha de saque das contas a pagar (Main.png): ladrilho tracejado com o
// selo do responsável, a etiqueta SAQUE e a descrição, a barra do devolvido,
// "R$ x de R$ y devolvidos", o que falta em verde-água (o restituído, o valor) e a pílula Restituir.
// Saque nunca atrasa. O corpo e a pílula são botões irmãos. Só leitura, a
// pílula vira "Só leitura" com o cadeado e o corpo só é botão com onVer.
export default function LinhaSaque({
  saque: s,
  categoria,
  pessoa,
  onAbrir,
  onRestituir,
  soLeitura = false,
  onVer,
  marcada,
  onMarcar,
  semToque = false,
}: Props) {
  // sem devolução (feature 20): saiu das sobras, sem barra nem Restituir
  const semDevolucao = s.from_leftovers === true
  // restituído por inteiro (feature 23): mostra o valor do saque, não "Falta R$ 0,00"
  const restituido = !semDevolucao && s.remaining === 0
  const mostraValor = semDevolucao || restituido
  const devolvidos = `${formatarReais(s.repaid)} de ${formatarReais(s.amount)} devolvidos`
  const conteudo = (
    <>
      <span className="ladrilho-com-selo ladrilho-saque">
        <Ladrilho cor={categoria?.color ?? '#8790AD'} icone={categoria?.icon ?? 'ellipsis'} borda="#5FD4C4" />
        {pessoa && <Avatar nome={pessoa.name} cor={pessoa.color} tamanho={20} rotulo={`Saque de ${pessoa.name}`} className="selo-avatar" />}
      </span>
      <span className="linha-despesa-texto">
        <span className="linha-saque-titulo">
          <span className="etiqueta-saque">SAQUE</span>
          <strong className="linha-saque-nome">{s.name}</strong>
        </span>
        {!semDevolucao && <progress className="barra-devolvido" aria-label="Devolvido" value={s.repaid} max={s.amount} />}
        <span className="linha-saque-meta">{semDevolucao ? 'Das sobras de contas pagas' : devolvidos}</span>
      </span>
    </>
  )
  const selecionando = marcada !== undefined
  const situacao = semDevolucao ? 'sem devolução' : restituido ? 'restituído' : null
  const rotulo = soLeitura
    ? `${s.name}: saque${pessoa ? ` de ${pessoa.name}` : ''}, só leitura, ${situacao ? `${situacao}, ${formatarReais(s.amount)}` : `falta ${formatarReais(s.remaining)}`}`
    : situacao
      ? `${s.name}: saque ${situacao}, ${formatarReais(s.amount)}`
      : `${s.name}: saque, ${devolvidos}, falta ${formatarReais(s.remaining)}`
  // o só leitura da Home não abre nada: o corpo só é botão para selecionar ou com onVer
  const clique = semToque ? undefined : selecionando ? onMarcar : soLeitura ? onVer : onAbrir
  const classes = ['linha-despesa', 'linha-saque', soLeitura && 'so-leitura', selecionando && 'selecionando', marcada && 'marcada'].filter(Boolean).join(' ')
  return (
    <div className={classes}>
      {clique ? (
        <button type="button" className="linha-despesa-corpo" aria-label={rotulo} aria-pressed={selecionando ? marcada : undefined} onClick={clique}>
          {conteudo}
        </button>
      ) : (
        <div className="linha-despesa-corpo">{conteudo}</div>
      )}
      <span className="linha-despesa-lado">
        <span className="linha-saque-falta">
          <span className="linha-saque-falta-rotulo">{mostraValor ? 'Valor' : 'Falta'}</span>
          <span className="linha-saque-falta-valor">{formatarReais(mostraValor ? s.amount : s.remaining)}</span>
        </span>
        {selecionando ? (
          <MarcadorSelecao marcada={marcada} />
        ) : soLeitura ? (
          <span className="so-leitura-selo">
            <Lock size={18} aria-hidden="true" />
            Só leitura
          </span>
        ) : semDevolucao ? (
          <span className="saque-sem-devolucao">
            <PiggyBank size={18} aria-hidden="true" />
            Sem devolução
          </span>
        ) : restituido ? (
          // quitado (os restituídos da Gestão, 13): nada a restituir; o corpo abre o Editar saque
          <span className="saque-quitado">
            <Check size={18} aria-hidden="true" />
            Restituído
          </span>
        ) : (
          <button type="button" className="pilula pilula-restituir" aria-label={`Restituir ${s.name}`} onClick={onRestituir}>
            Restituir
          </button>
        )}
      </span>
    </div>
  )
}
