import { AlignLeft, Calculator, Calendar, ChevronRight, Minus, PenLine, Plus, Tag, Trash2, UserRound, X } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import {
  type Alcance,
  type DespesaConta,
  type EdicaoDespesa,
  type Frequencia,
  type Lancamento,
  type NovaDespesa,
  type Tipo,
  editarDespesa,
  lancarDespesa,
} from '../../api/despesas'
import { editarReceita, lancarReceita } from '../../api/receitas'
import Folha from '../../componentes/Folha'
import OpcoesPessoa from '../../componentes/OpcoesPessoa'
import Ladrilho from '../../componentes/Ladrilho'
import { formatarReais } from '../../dinheiro'
import Calculadora from './Calculadora'
import DialogoAlcance from './DialogoAlcance'
import EscolherCategoria from './EscolherCategoria'
import { mensagemErro, opcoesEdicao, subtituloEdicao } from './textos'

type Props = {
  tipo?: Tipo // despesa (padrão) ou receita (feature 10): mesmos campos, outros textos e rotas
  eu: User
  users: User[]
  today: string // AAAA-MM-DD do /api/me
  // modo edição (feature 09): vem preenchido, a frequência fica travada e,
  // na fixa ou parcelada, salvar pergunta o alcance
  despesa?: Lancamento
  // a despesa e a categoria como ficaram (só na edição; na receita, só a categoria)
  onSalvo: (despesa?: DespesaConta, categoria?: Categoria) => void
  onFechar: () => void
  onDesatualizada?: () => void // edição com 409/404: a lista de trás recarrega
  // a lixeira no cabeçalho (a receita é editada direto, sem Detalhe)
  onExcluir?: () => void
  onCategoriaNova?: () => void // criou uma categoria daqui (feature 24)
}

const FREQUENCIAS: { valor: Frequencia; nome: string }[] = [
  { valor: 'single', nome: 'Única' },
  { valor: 'fixed', nome: 'Fixa' },
  { valor: 'installment', nome: 'Parcelada' },
]

// limites conferidos de novo na API (domain.PlanExpense): aqui só para o
// aviso chegar antes
const MIN_PARCELAS = 2
const MAX_PARCELAS = 48

const SEM_VALOR = 'Digite o valor.'
const SEM_CATEGORIA = 'Escolha a categoria.'
const SEM_DATA = 'Escolha a data.'
const CATEGORIA_EXCLUIDA = 'Essa categoria foi excluída. Escolha outra.'
const OUTRO_MES = 'Para mudar esta e as próximas, escolha um dia do mesmo mês.'
const FALHA = 'Não deu para salvar. Tente de novo.'

type Erros = { valor?: string; nome?: string; categoria?: string; data?: string; geral?: string }

const TRAVADA = { single: 'Única', fixed: 'Fixa', installment: 'Parcelada' } as const

// Nova despesa (04-telas.md, FormDespesa): valor pela calculadora,
// frequência, parcelas, data, nome, descrição, categoria e responsável. Com
// `despesa`, é o "Editar despesa" (feature 09). Com tipo="receita", o mesmo
// formulário serve à receita ("usa os mesmos campos e a mesma calculadora",
// 04-telas.md), com os textos e as rotas dela (feature 10).
export default function FormDespesa({ tipo = 'despesa', eu, users, today, despesa, onSalvo, onFechar, onDesatualizada, onExcluir, onCategoriaNova }: Props) {
  const editando = despesa !== undefined
  const receita = tipo === 'receita'
  const semNome = `Dê um nome para a ${tipo}.`
  const titulo = `${editando ? 'Editar' : 'Nova'} ${tipo}`
  const rotuloResponsavel = receita ? 'Responsável · quem recebe' : 'Responsável · quem pretende pagar'
  const [valor, setValor] = useState(despesa?.amount ?? 0)
  const [frequencia, setFrequencia] = useState<Frequencia>(despesa?.frequency ?? 'single')
  const [parcelas, setParcelas] = useState(MIN_PARCELAS)
  const [data, setData] = useState(despesa?.date ?? today)
  const [nome, setNome] = useState(despesa?.name ?? '')
  const [descricao, setDescricao] = useState(despesa?.description ?? '')
  const [categoria, setCategoria] = useState<Categoria | null>(null)
  const [responsavel, setResponsavel] = useState(despesa?.responsible_user_id ?? eu.id)
  const [perguntando, setPerguntando] = useState(false)
  // a categoria da despesa editada é achada quando a lista chega
  const categoriaInicial = useRef(despesa?.category_id)
  const [categorias, setCategorias] = useState<Categoria[] | null | undefined>(undefined)
  const [calculando, setCalculando] = useState(false)
  const [escolhendo, setEscolhendo] = useState(false)
  const [erros, setErros] = useState<Erros>({})
  const [salvando, setSalvando] = useState(false)
  const ids = { data: useId(), nome: useId(), descricao: useId(), erroValor: useId(), erroNome: useId(), erroData: useId(), erroCategoria: useId() }

  const carregar = useCallback(async () => {
    setCategorias(undefined)
    setCategorias(await listarCategorias())
  }, [])

  useEffect(() => {
    let ativo = true
    void listarCategorias().then((c) => {
      if (!ativo) return
      setCategorias(c)
      const inicial = c?.find((x) => x.id === categoriaInicial.current)
      if (inicial) setCategoria(inicial)
    })
    return () => {
      ativo = false
    }
  }, [])

  const parcelada = frequencia === 'installment'
  const rotuloValor = parcelada ? (editando ? 'VALOR DA PARCELA' : 'VALOR TOTAL') : 'VALOR'
  const repete = frequencia !== 'single'
  const dia = Number(data.slice(8, 10))
  const limpar = (campo: keyof Erros) => setErros((e) => ({ ...e, [campo]: undefined, geral: undefined }))

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (salvando) return
    const novos: Erros = {}
    if (valor <= 0) novos.valor = SEM_VALOR
    if (nome.trim() === '') novos.nome = semNome
    if (!categoria) novos.categoria = SEM_CATEGORIA
    if (data === '') novos.data = SEM_DATA
    setErros(novos)
    if (Object.keys(novos).length > 0 || !categoria) return
    if (despesa) {
      if (despesa.frequency === 'single') void gravarEdicao(despesa, categoria, undefined)
      else setPerguntando(true)
      return
    }

    const dados: NovaDespesa = {
      frequency: frequencia,
      amount: valor,
      date: data,
      name: nome.trim(),
      description: descricao.trim(),
      category_id: categoria.id,
      responsible_user_id: responsavel,
    }
    if (parcelada) dados.installments = parcelas
    setSalvando(true)
    const r = receita ? await lancarReceita(dados) : await lancarDespesa(dados)
    setSalvando(false)
    if (r.ok) {
      onSalvo()
      return
    }
    mostrarErro(r.erro)
  }

  // Edição: os erros sempre voltam para o formulário (o diálogo de alcance fecha)
  async function gravarEdicao(d: Lancamento, cat: Categoria, alcance: Alcance | undefined): Promise<null> {
    setSalvando(true)
    const dados: EdicaoDespesa = {
      amount: valor,
      date: data,
      name: nome.trim(),
      description: descricao.trim(),
      category_id: cat.id,
      responsible_user_id: responsavel,
    }
    const r = receita ? await editarReceita(d.id, alcance, dados) : await editarDespesa(d.id, alcance, dados)
    setSalvando(false)
    if (r.ok) {
      onSalvo('despesa' in r ? r.despesa : undefined, cat)
      return null
    }
    setPerguntando(false)
    if (r.erro === 'conflito' || r.erro === 'not_found') {
      setErros({ geral: mensagemErro(r.erro, 'salvar', tipo) })
      onDesatualizada?.()
      return null
    }
    mostrarErro(r.erro)
    return null
  }

  function mostrarErro(erro: string) {
    switch (erro) {
      case 'invalid_amount':
        setErros({ valor: SEM_VALOR })
        break
      case 'invalid_name':
        setErros({ nome: semNome })
        break
      case 'invalid_date':
        setErros({ data: SEM_DATA })
        break
      case 'date_outside_month':
        setErros({ data: OUTRO_MES })
        break
      case 'invalid_category':
        setCategoria(null)
        setErros({ categoria: CATEGORIA_EXCLUIDA })
        void carregar()
        break
      default:
        setErros({ geral: FALHA })
    }
  }

  return (
    <Folha
      titulo={titulo}
      alta
      onFechar={onFechar}
      acoes={
        onExcluir && (
          <>
            <button type="button" className="botao-icone" aria-label="Fechar" onClick={onFechar}>
              <X size={22} aria-hidden="true" />
            </button>
            <button type="button" className="botao-icone botao-circulo" aria-label="Excluir" onClick={onExcluir}>
              <Trash2 size={20} aria-hidden="true" />
            </button>
          </>
        )
      }
    >
      <form className="form-despesa" onSubmit={salvar} noValidate>
        <div className="campo">
          <button
            type="button"
            className={`bloco-valor${receita ? ' bloco-valor-receita' : ''}${erros.valor ? ' invalido' : ''}`}
            aria-describedby={erros.valor ? ids.erroValor : undefined}
            onClick={() => setCalculando(true)}
          >
            <span className="bloco-valor-rotulo">{rotuloValor}</span>
            <span className="bloco-valor-numero">{formatarReais(valor)}</span>
            {parcelada && !editando && (
              <span className="bloco-valor-parcela">
                {parcelas}× de <strong>{formatarReais(Math.floor(valor / parcelas))}</strong>
              </span>
            )}
            <span className="bloco-valor-dica">
              <Calculator size={18} aria-hidden="true" />
              Toque para calcular
            </span>
          </button>
          {erros.valor && (
            <p id={ids.erroValor} className="campo-erro centro" role="alert">
              {erros.valor}
            </p>
          )}
        </div>

        {despesa ? (
          <div className="campo">
            <span className="campo-rotulo forte">Frequência</span>
            <p className="frequencia-travada" data-testid="frequencia-travada">
              {TRAVADA[despesa.frequency]}
              {despesa.installment && ` · ${despesa.installment.n}/${despesa.installment.of}`}
            </p>
          </div>
        ) : (
          <fieldset className="campo">
            <legend className="campo-rotulo forte">Frequência</legend>
            <div className="segmentado">
              {FREQUENCIAS.map((f) => (
                <label key={f.valor} className="segmentado-item">
                  <input
                    type="radio"
                    name="frequencia"
                    className="visualmente-oculto"
                    value={f.valor}
                    checked={frequencia === f.valor}
                    onChange={() => setFrequencia(f.valor)}
                  />
                  {f.nome}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {parcelada && !editando && (
          <div className="cartao-parcelas">
            <div className="cartao-parcelas-texto">
              <strong>Parcelas</strong>
              <span>O total é dividido entre elas</span>
            </div>
            <div className="contador">
              <button
                type="button"
                className="contador-botao"
                aria-label="Menos uma parcela"
                disabled={parcelas <= MIN_PARCELAS}
                onClick={() => setParcelas((n) => Math.max(MIN_PARCELAS, n - 1))}
              >
                <Minus size={22} aria-hidden="true" />
              </button>
              <output className="contador-valor" data-testid="parcelas" aria-label="Parcelas">
                {parcelas}
              </output>
              <button
                type="button"
                className="contador-botao"
                aria-label="Mais uma parcela"
                disabled={parcelas >= MAX_PARCELAS}
                onClick={() => setParcelas((n) => Math.min(MAX_PARCELAS, n + 1))}
              >
                <Plus size={22} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <div className="cartao-campos">
          <div className="linha-campo">
            <Calendar size={22} className="linha-campo-icone" aria-hidden="true" />
            <div className="linha-campo-corpo">
              <label className="linha-campo-rotulo" htmlFor={ids.data}>
                {parcelada && !editando ? 'Data da 1ª parcela' : 'Data'}
              </label>
              <input
                id={ids.data}
                type="date"
                className="linha-campo-entrada"
                value={data}
                aria-invalid={Boolean(erros.data)}
                aria-describedby={erros.data ? ids.erroData : undefined}
                onChange={(e) => {
                  setData(e.target.value)
                  limpar('data')
                }}
              />
              {erros.data && (
                <p id={ids.erroData} className="campo-erro" role="alert">
                  {erros.data}
                </p>
              )}
            </div>
            {repete && dia > 0 && <span className="chip-dia">dia {dia}, todo mês</span>}
          </div>

          <div className="linha-campo">
            <PenLine size={22} className="linha-campo-icone" aria-hidden="true" />
            <div className="linha-campo-corpo">
              <label className="linha-campo-rotulo" htmlFor={ids.nome}>
                Nome
              </label>
              <input
                id={ids.nome}
                className="linha-campo-entrada"
                value={nome}
                maxLength={60}
                autoComplete="off"
                aria-invalid={Boolean(erros.nome)}
                aria-describedby={erros.nome ? ids.erroNome : undefined}
                onChange={(e) => {
                  setNome(e.target.value)
                  limpar('nome')
                }}
              />
              {erros.nome && (
                <p id={ids.erroNome} className="campo-erro" role="alert">
                  {erros.nome}
                </p>
              )}
            </div>
          </div>

          <div className="linha-campo">
            <AlignLeft size={22} className="linha-campo-icone" aria-hidden="true" />
            <div className="linha-campo-corpo">
              <label className="linha-campo-rotulo" htmlFor={ids.descricao}>
                Descrição
              </label>
              <input
                id={ids.descricao}
                className="linha-campo-entrada"
                value={descricao}
                maxLength={200}
                autoComplete="off"
                onChange={(e) => {
                  setDescricao(e.target.value)
                  limpar('geral')
                }}
              />
            </div>
          </div>

          <div className="linha-campo">
            <Tag size={22} className="linha-campo-icone" aria-hidden="true" />
            <div className="linha-campo-corpo">
              <button
                type="button"
                className={erros.categoria ? 'linha-campo-botao invalido' : 'linha-campo-botao'}
                aria-describedby={erros.categoria ? ids.erroCategoria : undefined}
                onClick={() => setEscolhendo(true)}
              >
                <span className="linha-campo-rotulo">Categoria</span>
                <span className="linha-campo-valor">
                  {categoria ? (
                    <>
                      <Ladrilho cor={categoria.color} icone={categoria.icon} tamanho={36} />
                      {categoria.name}
                    </>
                  ) : (
                    <span className="linha-campo-vazio">Escolher</span>
                  )}
                </span>
                <ChevronRight size={20} className="linha-campo-seta" aria-hidden="true" />
              </button>
              {erros.categoria && (
                <p id={ids.erroCategoria} className="campo-erro" role="alert">
                  {erros.categoria}
                </p>
              )}
            </div>
          </div>

          <div className="linha-campo">
            <UserRound size={22} className="linha-campo-icone" aria-hidden="true" />
            <div className="linha-campo-corpo">
              <span className="linha-campo-rotulo" aria-hidden="true">
                {rotuloResponsavel}
              </span>
              <OpcoesPessoa nome="responsavel" legenda={rotuloResponsavel} users={users} valor={responsavel} onMudar={setResponsavel} />
            </div>
          </div>
        </div>

        <div className="barra-salvar">
          {erros.geral && (
            <p className="campo-erro centro" role="alert">
              {erros.geral}
            </p>
          )}
          <button type="submit" className="botao-primario" disabled={salvando}>
            {editando ? 'Salvar alterações' : `Salvar ${tipo}`}
          </button>
        </div>
      </form>

      {calculando && (
        <Calculadora
          valor={valor}
          subtitulo={editando && parcelada ? 'Valor da parcela' : parcelada ? `Valor total da ${tipo}` : `Valor da ${tipo}`}
          onUsar={(c) => {
            setValor(c)
            limpar('valor')
            setCalculando(false)
          }}
          onFechar={() => setCalculando(false)}
        />
      )}
      {perguntando && despesa && categoria && (
        <DialogoAlcance
          titulo="Salvar alterações?"
          subtitulo={subtituloEdicao(despesa, tipo)}
          opcoes={opcoesEdicao(despesa)}
          rotulo="Salvar"
          enviar={(alcance) => gravarEdicao(despesa, categoria, alcance)}
          onFechar={() => setPerguntando(false)}
        />
      )}
      {escolhendo && (
        <EscolherCategoria
          categorias={categorias}
          atual={categoria?.id ?? ''}
          onEscolher={(c) => {
            setCategoria(c)
            limpar('categoria')
            setEscolhendo(false)
          }}
          onCriada={(c) => {
            setCategorias((l) => l && [...l, c])
            onCategoriaNova?.()
          }}
          onTentarDeNovo={() => void carregar()}
          onFechar={() => setEscolhendo(false)}
        />
      )}
    </Folha>
  )
}
