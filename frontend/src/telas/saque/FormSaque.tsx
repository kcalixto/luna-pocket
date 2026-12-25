import { AlignLeft, Calculator, Calendar, ChevronRight, PenLine, PiggyBank, Tag, Trash2, Undo2, UserRound, X } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react'
import type { User } from '../../api/auth'
import { type Categoria, listarCategorias } from '../../api/categorias'
import { saldo } from '../../api/despesas'
import { type ErroSaque, type Saque, desfazerRestituicao, editarSaque, excluirSaque, lancarSaque, lerSobras } from '../../api/saques'
import Folha from '../../componentes/Folha'
import Ladrilho from '../../componentes/Ladrilho'
import OpcoesPessoa from '../../componentes/OpcoesPessoa'
import PreviaSaldo from '../../componentes/PreviaSaldo'
import { dataCurta, formatarReais } from '../../dinheiro'
import Calculadora from '../despesa/Calculadora'
import DialogoAlcance from '../despesa/DialogoAlcance'
import EscolherCategoria from '../despesa/EscolherCategoria'
import { desatualizou, mensagemSaque } from './textos'

type Props = {
  eu: User
  users: User[]
  today: string // AAAA-MM-DD do /api/me
  // modo edição: vem preenchido, o responsável fica travado, a lixeira e o
  // "Desfazer última restituição" aparecem
  saque?: Saque
  onSalvo: (s: Saque) => void
  onMudou?: () => void // desfez uma restituição: a lista de trás recarrega
  onExcluido?: () => void
  onFechar: () => void
  onDesatualizada?: () => void // 409/404: a lista de trás recarrega
  onCategoriaNova?: () => void // criou uma categoria daqui (feature 24)
}

const SEM_VALOR = 'Digite o valor.'
const SEM_NOME = 'Dê um nome para o saque.'
const SEM_CATEGORIA = 'Escolha a categoria.'
const SEM_DATA = 'Escolha a data.'
const CATEGORIA_EXCLUIDA = 'Essa categoria foi excluída. Escolha outra.'
const RESPONSAVEL = 'Responsável · quem devolve'
const SOBRAS = 'Sacar das sobras · não precisa devolver'
const acimaDasSobras = (limite: number) => `Acima das sobras: até ${formatarReais(limite)}.`

type Erros = { valor?: string; nome?: string; categoria?: string; data?: string; geral?: string }

// Novo e Editar saque (não desenhados; 04-telas.md: data, descrição,
// categoria, valor e responsável), no padrão do FormDespesa. Mostra a prévia
// do saldo (decisão do dono): lançar tira o valor; editar, a diferença.
export default function FormSaque({ eu, users, today, saque, onSalvo, onMudou, onExcluido, onFechar, onDesatualizada, onCategoriaNova }: Props) {
  // o saque como está agora (desfazer uma restituição troca)
  const [atualSaque, setAtualSaque] = useState(saque)
  const editando = atualSaque !== undefined
  const [valor, setValor] = useState(saque?.amount ?? 0)
  const [data, setData] = useState(saque?.date ?? today)
  const [nome, setNome] = useState(saque?.name ?? '')
  const [descricao, setDescricao] = useState(saque?.description ?? '')
  const [categoria, setCategoria] = useState<Categoria | null>(null)
  const [responsavel, setResponsavel] = useState(saque?.responsible_user_id ?? eu.id)
  const categoriaInicial = useRef(saque?.category_id)
  // as sobras só importam ao lançar ou ao editar um sem devolução (feature 20)
  const precisaSobras = useRef(!saque || saque.from_leftovers === true)
  const [categorias, setCategorias] = useState<Categoria[] | null | undefined>(undefined)
  const [saldoAtual, setSaldoAtual] = useState<number | null>(null)
  const [calculando, setCalculando] = useState(false)
  const [escolhendo, setEscolhendo] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const [erros, setErros] = useState<Erros>({})
  const [salvando, setSalvando] = useState(false)
  const [desfazendo, setDesfazendo] = useState(false)
  // sem devolução (feature 20): escolhido só ao lançar; as sobras disponíveis
  // vêm da API (undefined = lendo, null = falhou)
  const [dasSobras, setDasSobras] = useState(saque?.from_leftovers ?? false)
  const [sobras, setSobras] = useState<number | null | undefined>(undefined)
  const ids = {
    data: useId(),
    nome: useId(),
    descricao: useId(),
    erroValor: useId(),
    erroNome: useId(),
    erroData: useId(),
    erroCategoria: useId(),
    sobras: useId(),
    ajudaSobras: useId(),
  }

  const carregar = useCallback(async () => {
    setCategorias(undefined)
    setCategorias(await listarCategorias())
  }, [])
  const lerSaldo = useCallback(async () => setSaldoAtual(await saldo()), [])

  useEffect(() => {
    let ativo = true
    void listarCategorias().then((c) => {
      if (!ativo) return
      setCategorias(c)
      const inicial = c?.find((x) => x.id === categoriaInicial.current)
      if (inicial) setCategoria(inicial)
    })
    void saldo().then((s) => {
      if (ativo) setSaldoAtual(s)
    })
    if (precisaSobras.current) {
      void lerSobras().then((n) => {
        if (ativo) setSobras(n)
      })
    }
    return () => {
      ativo = false
    }
  }, [])

  const limpar = (campo: keyof Erros) => setErros((e) => ({ ...e, [campo]: undefined, geral: undefined }))
  // lançar tira o valor; editar tira (ou devolve) só a diferença
  const delta = -(valor - (atualSaque?.amount ?? 0))
  const ultima = atualSaque?.repayments.at(-1)
  // o limite do sem devolução: as sobras, mais o valor atual ao editar
  const limite = typeof sobras === 'number' ? sobras + (atualSaque?.from_leftovers ? atualSaque.amount : 0) : null
  const semSobras = !editando && typeof sobras === 'number' && sobras <= 0
  const ajudaSobras = editando
    ? [atualSaque?.from_leftovers && limite !== null ? `Até ${formatarReais(limite)}, o que sobrou das contas pagas.` : '', 'Não muda depois de lançado.']
        .filter(Boolean)
        .join(' ')
    : sobras === undefined
      ? ''
      : sobras === null
        ? 'Não deu para ler as sobras.'
        : semSobras
          ? 'Não há sobras para sacar.'
          : `Até ${formatarReais(sobras)}, o que sobrou das contas pagas.`

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (salvando) return
    const novos: Erros = {}
    if (valor <= 0) novos.valor = SEM_VALOR
    if (nome.trim() === '') novos.nome = SEM_NOME
    if (!categoria) novos.categoria = SEM_CATEGORIA
    if (data === '') novos.data = SEM_DATA
    // só aumentar tira das sobras (diminuir devolve, mesmo com elas negativas)
    if (!novos.valor && dasSobras && limite !== null && valor > limite && valor > (atualSaque?.amount ?? 0)) novos.valor = acimaDasSobras(limite)
    setErros(novos)
    if (Object.keys(novos).length > 0 || !categoria) return
    const dados = { date: data, name: nome.trim(), description: descricao.trim(), category_id: categoria.id, amount: valor }
    setSalvando(true)
    const r = atualSaque
      ? await editarSaque(atualSaque.id, dados)
      : await lancarSaque({ ...dados, responsible_user_id: responsavel, ...(dasSobras ? { from_leftovers: true } : {}) })
    setSalvando(false)
    if (r.ok) {
      onSalvo(r.saque)
      return
    }
    mostrarErro(r.erro)
  }

  function mostrarErro(erro: ErroSaque) {
    switch (erro) {
      case 'invalid_amount':
        setErros({ valor: SEM_VALOR })
        break
      case 'below_repaid':
        setErros({ valor: mensagemSaque(erro, 'salvar', atualSaque!) })
        break
      case 'exceeds_leftovers':
        // as sobras mudaram: relê e o aviso já traz o limite novo
        void lerSobras().then((n) => {
          setSobras(n)
          const novo = typeof n === 'number' ? n + (atualSaque?.from_leftovers ? atualSaque.amount : 0) : null
          setErros({ valor: novo !== null ? acimaDasSobras(novo) : 'Acima das sobras de contas pagas.' })
        })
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
        setErros({ geral: atualSaque ? mensagemSaque(erro, 'salvar', atualSaque) : 'Não deu para salvar. Tente de novo.' })
        // um conflito pode ser outro movimento mexendo nas sobras (ADR 0007)
        if (erro === 'conflito' && dasSobras) void lerSobras().then(setSobras)
        if (atualSaque && desatualizou(erro)) onDesatualizada?.()
    }
  }

  async function desfazer(s: Saque) {
    setDesfazendo(true)
    setErros({})
    const r = await desfazerRestituicao(s.id)
    setDesfazendo(false)
    if (r.ok) {
      setAtualSaque(r.saque)
      onMudou?.()
      void lerSaldo()
      return
    }
    setErros({ geral: mensagemSaque(r.erro, 'desfazer', s) })
    if (desatualizou(r.erro)) onDesatualizada?.()
  }

  async function excluir(s: Saque): Promise<string | null> {
    const r = await excluirSaque(s.id)
    if (r.ok) {
      onExcluido?.()
      return null
    }
    if (desatualizou(r.erro)) onDesatualizada?.()
    return mensagemSaque(r.erro, 'excluir', s)
  }

  return (
    <Folha
      titulo={editando ? 'Editar saque' : 'Novo saque'}
      alta
      onFechar={onFechar}
      acoes={
        editando && (
          <>
            <button type="button" className="botao-icone" aria-label="Fechar" onClick={onFechar}>
              <X size={22} aria-hidden="true" />
            </button>
            <button type="button" className="botao-icone botao-circulo" aria-label="Excluir" onClick={() => setExcluindo(true)}>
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
            className={`bloco-valor bloco-valor-saque${erros.valor ? ' invalido' : ''}`}
            aria-describedby={erros.valor ? ids.erroValor : undefined}
            onClick={() => setCalculando(true)}
          >
            <span className="bloco-valor-rotulo">VALOR</span>
            <span className="bloco-valor-numero">{formatarReais(valor)}</span>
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

        <div className="cartao-campos">
          <div className="linha-campo">
            <Calendar size={22} className="linha-campo-icone" aria-hidden="true" />
            <div className="linha-campo-corpo">
              <label className="linha-campo-rotulo" htmlFor={ids.data}>
                Data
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
                {RESPONSAVEL}
              </span>
              <OpcoesPessoa nome="responsavel" legenda={RESPONSAVEL} users={users} eu={eu} valor={responsavel} onMudar={setResponsavel} travado={editando} />
            </div>
          </div>
        </div>

        <div className="cartao-campos">
          <div className="linha-campo linha-interruptor">
            <PiggyBank size={22} className="linha-campo-icone" aria-hidden="true" />
            <div className="linha-campo-corpo">
              <label className="linha-interruptor-rotulo" htmlFor={ids.sobras}>
                {SOBRAS}
              </label>
              {ajudaSobras && (
                <p id={ids.ajudaSobras} className="linha-interruptor-ajuda">
                  {ajudaSobras}
                </p>
              )}
            </div>
            <input
              id={ids.sobras}
              type="checkbox"
              role="switch"
              className="interruptor"
              checked={dasSobras}
              aria-checked={dasSobras}
              // ligado, sempre dá para desligar (as sobras podem ter acabado depois)
              disabled={editando || (!dasSobras && (sobras === undefined || sobras === null || semSobras))}
              aria-describedby={ajudaSobras ? ids.ajudaSobras : undefined}
              onChange={(e) => {
                setDasSobras(e.target.checked)
                limpar('valor')
              }}
            />
          </div>
        </div>

        {atualSaque && ultima && (
          <div className="detalhe-desfazer">
            <button type="button" className="botao-fantasma" disabled={desfazendo} onClick={() => void desfazer(atualSaque)}>
              <Undo2 size={20} aria-hidden="true" />
              {`Desfazer última restituição · ${formatarReais(ultima.amount)} em ${dataCurta(ultima.date)}`}
            </button>
            <p className="detalhe-desfazer-nota">Tira {formatarReais(ultima.amount)} do saldo.</p>
          </div>
        )}

        <div className="barra-salvar">
          {delta !== 0 && <PreviaSaldo atual={saldoAtual} delta={delta} />}
          {erros.geral && (
            <p className="campo-erro centro" role="alert">
              {erros.geral}
            </p>
          )}
          <button type="submit" className="botao-primario" disabled={salvando}>
            {editando ? 'Salvar alterações' : 'Salvar saque'}
          </button>
        </div>
      </form>

      {calculando && (
        <Calculadora
          valor={valor}
          subtitulo="Valor do saque"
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
          onCriada={(c) => {
            setCategorias((l) => l && [...l, c])
            onCategoriaNova?.()
          }}
          onTentarDeNovo={() => void carregar()}
          onFechar={() => setEscolhendo(false)}
        />
      )}
      {excluindo && atualSaque && (
        <DialogoAlcance
          titulo={`Excluir “${atualSaque.name}”?`}
          subtitulo={`Saque de ${formatarReais(atualSaque.amount)} em ${dataCurta(atualSaque.date)}.`}
          nota={atualSaque.remaining > 0 ? `Devolve ${formatarReais(atualSaque.remaining)} ao saldo.` : undefined}
          rotulo="Excluir"
          perigo
          enviar={() => excluir(atualSaque)}
          onFechar={() => setExcluindo(false)}
        />
      )}
    </Folha>
  )
}
