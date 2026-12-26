import { useEffect, useRef, useState } from 'react'
import type { User } from '../../api/auth'
import { saldo } from '../../api/despesas'
import { type ErroLote, type ResultadoLote, pagarLote, restituirLote, separarLote } from '../../api/lote'
import Folha from '../../componentes/Folha'
import OpcoesPessoa from '../../componentes/OpcoesPessoa'
import PreviaSaldo from '../../componentes/PreviaSaldo'
import { formatarReais } from '../../dinheiro'
import type { AcaoLote, TipoAcao } from './lote'

type Props = {
  acao: AcaoLote
  eu: User
  users: User[]
  onFeito: () => void
  onMudou: () => void // a lista ficou velha: recarrega por trás, sem fechar
  onFechar: () => void
}

type Textos = {
  nome: string
  conta: [string, string] // singular e plural
  valor: string
  aviso: string
  mudou: string
  sinal: 1 | -1 // separar e restituir somam ao saldo; pagar tira
  classe: string
}

const CONTA = {
  conta: ['conta', 'contas'] as [string, string],
  aviso: 'Não dá para desfazer em lote, só uma conta de cada vez.',
  mudou: 'Alguma dessas contas mudou, e nada foi feito. Feche e marque de novo.',
}
const TEXTOS: Record<TipoAcao, Textos> = {
  separar: { ...CONTA, nome: 'Separar', valor: 'Cada uma pelo valor previsto.', sinal: 1, classe: 'botao-primario' },
  pagar: { ...CONTA, nome: 'Pagar', valor: 'Cada uma pelo valor separado.', sinal: -1, classe: 'botao-pagar' },
  restituir: {
    nome: 'Restituir',
    conta: ['saque', 'saques'],
    valor: 'Cada um pelo que falta devolver.',
    aviso: 'Não dá para desfazer em lote, só um saque de cada vez.',
    mudou: 'Algum desses saques mudou, e nada foi feito. Feche e marque de novo.',
    sinal: 1,
    classe: 'botao-restituir',
  },
}

function mensagem(erro: ErroLote, t: Textos): string {
  if (erro === 'mudou') return t.mudou
  if (erro === 'muitas') return 'Escolha até 30 de cada vez.'
  return `Não deu para ${t.nome.toLowerCase()}. Tente de novo.`
}

// A confirmação de uma ação em lote (feature 25). Os itens são os do momento
// em que abriu: é o que a pessoa leu e confirma, mesmo que a lista recarregue
// por trás. Quem separa vale para o lote todo.
export default function ConfirmarLote({ acao, eu, users, onFeito, onMudou, onFechar }: Props) {
  const t = TEXTOS[acao.tipo]
  const [quem, setQuem] = useState(eu.id)
  const [atual, setAtual] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const montado = useRef(false)

  useEffect(() => {
    montado.current = true
    void saldo().then((s) => {
      if (montado.current) setAtual(s)
    })
    return () => {
      montado.current = false
    }
  }, [])

  function enviar(): Promise<ResultadoLote> {
    if (acao.tipo === 'separar') return separarLote(acao.itens, quem)
    return acao.tipo === 'pagar' ? pagarLote(acao.itens) : restituirLote(acao.itens)
  }

  async function confirmar() {
    setEnviando(true)
    setErro(null)
    const r = await enviar()
    // recarrega também na falha: a resposta pode ter se perdido depois de gravar
    if (!r.ok && r.erro !== 'muitas') onMudou()
    if (!montado.current) {
      // o Esc ou o voltar fecharam com o pedido em curso: a pessoa pode já
      // estar em outra seleção, então só a lista se atualiza
      if (r.ok) onMudou()
      return
    }
    setEnviando(false)
    if (r.ok) onFeito()
    else setErro(mensagem(r.erro, t))
  }

  const n = acao.itens.length
  return (
    <Folha titulo={`${t.nome} ${n} ${t.conta[n === 1 ? 0 : 1]}?`} subtitulo={t.valor} centro onFechar={onFechar}>
      <div className="dialogo-alcance dialogo-lote">
        {acao.tipo === 'separar' && (
          <div className="folha-valor-pessoa">
            <span className="campo-valor-rotulo" aria-hidden="true">
              Quem está separando
            </span>
            <OpcoesPessoa nome="quem-separa-lote" legenda="Quem está separando" users={users} eu={eu} valor={quem} onMudar={setQuem} />
          </div>
        )}
        <PreviaSaldo atual={atual} delta={t.sinal * acao.total} />
        <p className="dialogo-alcance-nota">{t.aviso}</p>
        {erro && (
          <p className="campo-erro centro" role="alert">
            {erro}
          </p>
        )}
        <div className="dialogo-botoes">
          {/* enquanto envia, o pedido já foi: cancelar não desfaria nada */}
          <button type="button" className="botao-secundario" disabled={enviando} onClick={onFechar}>
            Cancelar
          </button>
          <button type="button" className={t.classe} disabled={enviando} onClick={() => void confirmar()}>
            {`${t.nome} ${formatarReais(acao.total)}`}
          </button>
        </div>
      </div>
    </Folha>
  )
}
