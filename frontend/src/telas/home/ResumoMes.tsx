import { ChevronRight } from 'lucide-react'
import { type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { type Mes, lerMes } from '../../api/mes'
import { formatarReais } from '../../dinheiro'
import Receitas from './Receitas'
import { type ResumoHome, formatarPct, resumoHome } from './resumo'
import { comSinal } from './sinal'

type Props = {
  mes: string
  eu: User
  pessoa?: User // de quem é a home (feature 12); sem ela, de quem está logado
  users: User[]
  today: string
  versao: number // sobe quando algo muda na Home (lançamento, ação na lista): recarrega
  onResumo?: (r: ResumoHome | null) => void // o rodapé da lista usa os mesmos números
}

type Pronto = { tipo: 'pronto'; dados: Mes; categorias: Categoria[] }
type Lido = { tipo: 'erro' } | Pronto

async function buscar(mes: string): Promise<Lido> {
  const [dados, categorias] = await Promise.all([lerMes(mes), listarCategorias()])
  if (!dados) return { tipo: 'erro' }
  return { tipo: 'pronto', dados, categorias: categorias ?? [] }
}

// Card do topo da Home (Main.png): A pagar (abre a tela de Despesas, feature 23), A receber (abre a folha
// Receitas), a Sobra do mês e "As contas usam X% da renda" (feature 12). As somas saem
// da lista limpa do mês (ADR 0004: o front só soma): A pagar pela pessoa
// efetiva, com o valor efetivo; A receber pelo responsável (02-dados.md).
export default function ResumoMes({ mes, eu, pessoa = eu, users, today, versao, onResumo }: Props) {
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

  const resumo = useMemo(() => (pronto ? resumoHome(pronto.dados, pessoa.id) : null), [pronto, pessoa.id])
  const { aPagar, aReceber, sobra, pct } = resumo ?? { aPagar: 0, aReceber: 0, sobra: 0, pct: null }
  const minhas = pronto ? pronto.dados.receitas.filter((r) => r.responsible_user_id === pessoa.id) : []

  // o rodapé da lista recebe os números da última leitura boa
  useEffect(() => {
    onResumo?.(resumo)
  }, [resumo, onResumo])

  return (
    <>
      {conteudo()}
      {aberta && pronto && (
        <Receitas
          mes={mes}
          pessoa={pessoa}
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
          {/* abre a tela de Despesas da pessoa da home (feature 23), como o A receber abre as receitas */}
          <Link to="/despesas" className="resumo-coluna resumo-pagar">
            <span className="resumo-rotulo">
              A pagar <ChevronRight size={16} aria-hidden="true" />
            </span>
            <strong className="resumo-valor resumo-a-pagar" data-testid="a-pagar">
              {formatarReais(aPagar)}
            </strong>
          </Link>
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
        <div className="resumo-renda" data-testid="renda">
          <p className="resumo-renda-texto">
            <span>As contas usam</span>
            <strong>{formatarPct(pct)} da renda</strong>
          </p>
          {/* a barra enche até 100%: passar disso não estoura (o número continua certo) */}
          <progress
            className="barra-renda"
            aria-label={`As contas usam ${formatarPct(pct)} da renda`}
            value={pct === null ? 0 : Math.min(aPagar, aReceber)}
            max={Math.max(aReceber, 1)}
            style={{ '--cor-pessoa': pessoa.color } as CSSProperties}
          />
        </div>
      </section>
    )
  }
}
