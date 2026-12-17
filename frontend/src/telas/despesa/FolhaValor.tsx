import { Info } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { type DespesaConta, type ResultadoAcao, saldo } from '../../api/despesas'
import CampoValor from '../../componentes/CampoValor'
import Folha from '../../componentes/Folha'
import PreviaSaldo from '../../componentes/PreviaSaldo'
import { formatarReais } from '../../dinheiro'
import { mensagemErro, subtituloConta } from './textos'

type Props = {
  titulo: string
  rotulo: string // do campo de valor
  dica: string
  despesa: DespesaConta
  sugerido: number
  sinal: 1 | -1 // separar soma ao saldo; pagar tira
  acao: 'Separar' | 'Pagar'
  cor: string
  classeBotao: string
  nota?: string
  children?: ReactNode // o que fica entre a dica e a prévia (quem separa)
  enviar: (valor: number) => Promise<ResultadoAcao>
  onFeito: (d: DespesaConta) => void
  onFechar: () => void
  // 409/404: a despesa mudou no servidor; quem abriu recarrega o que mostra
  onDesatualizada?: () => void
}

// O padrão das folhas Separar e Pagar (Separar.png): valor sugerido e
// editável pela calculadora, prévia do saldo, Cancelar | ação.
export default function FolhaValor(p: Props) {
  const [valor, setValor] = useState(p.sugerido)
  const [atual, setAtual] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    let ativo = true
    void saldo().then((s) => {
      if (ativo) setAtual(s)
    })
    return () => {
      ativo = false
    }
  }, [])

  async function confirmar() {
    if (valor <= 0) {
      setErro('Digite o valor.')
      return
    }
    setEnviando(true)
    setErro(null)
    const r = await p.enviar(valor)
    setEnviando(false)
    if (r.ok) {
      p.onFeito(r.despesa)
      return
    }
    setErro(mensagemErro(r.erro, p.acao.toLowerCase()))
    if (r.erro === 'conflito' || r.erro === 'not_found') p.onDesatualizada?.()
  }

  return (
    <Folha titulo={p.titulo} subtitulo={subtituloConta(p.despesa)} onFechar={p.onFechar}>
      <div className="folha-valor">
        <CampoValor rotulo={p.rotulo} valor={valor} onMudar={setValor} cor={p.cor} />
        <p className="folha-valor-dica">{p.dica}</p>
        {p.children}
        <PreviaSaldo atual={atual} delta={p.sinal * valor} />
        {p.nota && (
          <p className="folha-valor-nota">
            <Info size={20} aria-hidden="true" />
            {p.nota}
          </p>
        )}
        {erro && (
          <p className="campo-erro centro" role="alert">
            {erro}
          </p>
        )}
        <div className="folha-valor-botoes">
          {/* enquanto envia, o pedido já foi: cancelar não desfaria nada */}
          <button type="button" className="botao-secundario" disabled={enviando} onClick={p.onFechar}>
            Cancelar
          </button>
          <button type="button" className={p.classeBotao} disabled={enviando} onClick={() => void confirmar()}>
            {`${p.acao} ${formatarReais(valor)}`}
          </button>
        </div>
      </div>
    </Folha>
  )
}
