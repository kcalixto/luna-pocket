import { ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { type Mes, lerMes } from '../../api/mes'
import { formatarReais } from '../../dinheiro'
import Receitas from './Receitas'
import { comSinal } from './sinal'

type Props = {
  mes: string
  eu: User // a home é de quem está logado até a feature 12
  users: User[]
  today: string
  versao: number // sobe quando algo muda na Home (lançamento, ação na lista): recarrega
}

type Pronto = { tipo: 'pronto'; dados: Mes; categorias: Categoria[] }
type Lido = { tipo: 'erro' } | Pronto

async function buscar(mes: string): Promise<Lido> {
  const [dados, categorias] = await Promise.all([lerMes(mes), listarCategorias()])
  if (!dados) return { tipo: 'erro' }
  return { tipo: 'pronto', dados, categorias: categorias ?? [] }
}

// Card do topo da Home (Main.png, sem a barra de % que vem na feature 12):
// A pagar, A receber (abre a folha Receitas) e a Sobra do mês. As somas saem
// da lista limpa do mês (ADR 0004: o front só soma): A pagar pela pessoa
// efetiva, com o valor efetivo; A receber pelo responsável (02-dados.md).
export default function ResumoMes({ mes, eu, users, today, versao }: Props) {
  const [tentativa, setTentativa] = useState(0)
  const [aberta, setAberta] = useState(false)
  const pedido = `${mes}|${versao}|${tentativa}`
  // pronto: a última leitura boa do mês, para a folha aberta não sumir numa
  // recarga que falha (nem piscar enquanto recarrega)
  const [lido, setLido] = useState<{ pedido: string; mes: string; valor: Lido; pronto: Pronto | null } | null>(null)

  useEffect(() => {
    let ativo = true
    void buscar(mes).then((valor) => {
      if (!ativo) return
      setLido((antes) => ({ pedido, mes, valor, pronto: valor.tipo === 'pronto' ? valor : antes?.mes === mes ? antes.pronto : null }))
    })
    return () => {
      ativo = false
    }
  }, [mes, pedido])

  const recarregar = useCallback(() => setTentativa((n) => n + 1), [])
  const pronto = lido?.mes === mes ? lido.pronto : null
  const erro = lido?.pedido === pedido && lido.valor.tipo === 'erro'

  const aPagar = pronto ? pronto.dados.despesas.filter((d) => d.effective_user_id === eu.id).reduce((s, d) => s + d.effective_amount, 0) : 0
  const minhas = pronto ? pronto.dados.receitas.filter((r) => r.responsible_user_id === eu.id) : []
  const aReceber = minhas.reduce((s, r) => s + r.amount, 0)
  const sobra = aReceber - aPagar

  return (
    <>
      {conteudo()}
      {aberta && pronto && (
        <Receitas
          mes={mes}
          pessoa={eu}
          users={users}
          today={today}
          receitas={minhas}
          categorias={pronto.categorias}
          aPagar={aPagar}
          falhou={erro}
          onMudou={recarregar}
          onFechar={() => setAberta(false)}
        />
      )}
    </>
  )

  function conteudo() {
    if (erro) {
      return (
        <div className="resumo-mes aviso-erro" role="alert">
          <p>Não deu para carregar o resumo.</p>
          <button type="button" className="botao-contorno" onClick={recarregar}>
            Tentar de novo
          </button>
        </div>
      )
    }
    if (!pronto) {
      return (
        <output className="resumo-mes esqueletos" aria-label="Carregando o resumo">
          <span className="esqueleto esqueleto-resumo" />
        </output>
      )
    }
    return (
      <section className="resumo-mes cartao-resumo" aria-label="Resumo do mês">
        <div className="resumo-colunas">
          <div className="resumo-coluna">
            <span className="resumo-rotulo">A pagar</span>
            <strong className="resumo-valor resumo-a-pagar" data-testid="a-pagar">
              {formatarReais(aPagar)}
            </strong>
          </div>
          <button type="button" className="resumo-coluna resumo-receber" onClick={() => setAberta(true)}>
            <span className="resumo-rotulo">
              A receber <ChevronRight size={16} aria-hidden="true" />
            </span>
            <strong className="resumo-valor resumo-a-receber" data-testid="a-receber">
              {formatarReais(aReceber)}
            </strong>
          </button>
        </div>
        <div className="resumo-sobra">
          <span className="resumo-sobra-texto">
            <strong>Sobra do mês</strong>
            <span>a receber − a pagar</span>
          </span>
          <strong className={sobra < 0 ? 'resumo-sobra-valor negativa' : 'resumo-sobra-valor positiva'} data-testid="sobra">
            {comSinal(sobra)}
          </strong>
        </div>
      </section>
    )
  }
}
