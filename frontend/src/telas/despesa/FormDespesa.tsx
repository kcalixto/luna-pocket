import { AlignLeft, Calculator, Calendar, ChevronRight, Minus, PenLine, Plus, Tag, UserRound } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { type Frequencia, type NovaDespesa, lancarDespesa } from '../../api/despesas'
import Avatar from '../../componentes/Avatar'
import Folha from '../../componentes/Folha'
import Ladrilho from '../../componentes/Ladrilho'
import { formatarReais } from '../../dinheiro'
import Calculadora from './Calculadora'
import EscolherCategoria from './EscolherCategoria'

type Props = {
  eu: User
  users: User[]
  today: string // AAAA-MM-DD do /api/me
  onSalvo: () => void
  onFechar: () => void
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
const SEM_NOME = 'Dê um nome para a despesa.'
const SEM_CATEGORIA = 'Escolha a categoria.'
const SEM_DATA = 'Escolha a data.'
const CATEGORIA_EXCLUIDA = 'Essa categoria foi excluída. Escolha outra.'
const FALHA = 'Não deu para salvar. Tente de novo.'

type Erros = { valor?: string; nome?: string; categoria?: string; data?: string; geral?: string }

// Nova despesa (04-telas.md, FormDespesa): valor pela calculadora,
// frequência, parcelas, data, nome, descrição, categoria e responsável.
export default function FormDespesa({ eu, users, today, onSalvo, onFechar }: Props) {
  const [valor, setValor] = useState(0)
  const [frequencia, setFrequencia] = useState<Frequencia>('single')
  const [parcelas, setParcelas] = useState(MIN_PARCELAS)
  const [data, setData] = useState(today)
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [categoria, setCategoria] = useState<Categoria | null>(null)
  const [responsavel, setResponsavel] = useState(eu.id)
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
      if (ativo) setCategorias(c)
    })
    return () => {
      ativo = false
    }
  }, [])

  const parcelada = frequencia === 'installment'
  const repete = frequencia !== 'single'
  const dia = Number(data.slice(8, 10))
  const limpar = (campo: keyof Erros) => setErros((e) => ({ ...e, [campo]: undefined, geral: undefined }))

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (salvando) return
    const novos: Erros = {}
    if (valor <= 0) novos.valor = SEM_VALOR
    if (nome.trim() === '') novos.nome = SEM_NOME
    if (!categoria) novos.categoria = SEM_CATEGORIA
    if (data === '') novos.data = SEM_DATA
    setErros(novos)
    if (Object.keys(novos).length > 0 || !categoria) return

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
    const r = await lancarDespesa(dados)
    setSalvando(false)
    if (r.ok) {
      onSalvo()
      return
    }
    switch (r.erro) {
      case 'invalid_amount':
        setErros({ valor: SEM_VALOR })
        break
      case 'invalid_name':
        setErros({ nome: SEM_NOME })
        break
      case 'invalid_date':
        setErros({ data: SEM_DATA })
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
    <Folha titulo="Nova despesa" alta onFechar={onFechar}>
      <form className="form-despesa" onSubmit={salvar} noValidate>
        <div className="campo">
          <button
            type="button"
            className={erros.valor ? 'bloco-valor invalido' : 'bloco-valor'}
            aria-describedby={erros.valor ? ids.erroValor : undefined}
            onClick={() => setCalculando(true)}
          >
            <span className="bloco-valor-rotulo">{parcelada ? 'VALOR TOTAL' : 'VALOR'}</span>
            <span className="bloco-valor-numero">{formatarReais(valor)}</span>
            {parcelada && (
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

        {parcelada && (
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
                {parcelada ? 'Data da 1ª parcela' : 'Data'}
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

          {/* a legend precisa ser filha direta do fieldset para dar nome ao grupo;
              a visível ao lado é só para os olhos */}
          <fieldset className="linha-campo">
            <legend className="visualmente-oculto">Responsável · quem pretende pagar</legend>
            <UserRound size={22} className="linha-campo-icone" aria-hidden="true" />
            <div className="linha-campo-corpo">
              <span className="linha-campo-rotulo" aria-hidden="true">
                Responsável · quem pretende pagar
              </span>
              <div className="opcoes-pessoa">
                {users.map((u) => (
                  <label
                    key={u.id}
                    className="opcao-pessoa"
                    style={responsavel === u.id ? { borderColor: u.color, background: `${u.color}2E` } : undefined}
                  >
                    <input
                      type="radio"
                      name="responsavel"
                      className="visualmente-oculto"
                      value={u.id}
                      checked={responsavel === u.id}
                      onChange={() => setResponsavel(u.id)}
                    />
                    <Avatar nome={u.name} cor={u.color} tamanho={28} decorativo />
                    {u.name}
                  </label>
                ))}
              </div>
            </div>
          </fieldset>
        </div>

        <div className="barra-salvar">
          {erros.geral && (
            <p className="campo-erro centro" role="alert">
              {erros.geral}
            </p>
          )}
          <button type="submit" className="botao-primario" disabled={salvando}>
            Salvar despesa
          </button>
        </div>
      </form>

      {calculando && (
        <Calculadora
          valor={valor}
          subtitulo={parcelada ? 'Valor total da despesa' : 'Valor da despesa'}
          onUsar={(c) => {
            setValor(c)
            limpar('valor')
            setCalculando(false)
          }}
          onFechar={() => setCalculando(false)}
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
          onTentarDeNovo={() => void carregar()}
          onFechar={() => setEscolhendo(false)}
        />
      )}
    </Folha>
  )
}
