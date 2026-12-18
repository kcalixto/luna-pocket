import { Check, CircleAlert, Pencil, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { User } from '../../api/auth'
import type { Categoria } from '../../api/categorias'
import { type DespesaConta, desfazer } from '../../api/despesas'
import Avatar from '../../componentes/Avatar'
import Folha from '../../componentes/Folha'
import Ladrilho from '../../componentes/Ladrilho'
import { dataCurta, formatarReais } from '../../dinheiro'
import ExcluirLancamento from './ExcluirLancamento'
import FormDespesa from './FormDespesa'
import Pagar from './Pagar'
import Separar from './Separar'
import { mensagemErro, nomeComParcela } from './textos'

type Props = {
  despesa: DespesaConta
  categoria?: Categoria
  eu: User
  users: User[]
  onMudou: () => void // separou, pagou, desfez ou editou: a lista de trás recarrega
  onExcluida: () => void // quem abriu fecha o Detalhe e recarrega
  onFechar: () => void
}

const FREQUENCIA = { single: 'única', fixed: 'fixa', installment: 'parcelada' } as const
const ORDEM = { pending: 0, reserved: 1, paid: 2 } as const

// Detalhe da despesa (Detalhe.png, 05-fluxos.md): o passo a passo do ciclo,
// o botão do próximo passo e o Desfazer. Depois de agir, continua aberto com a
// despesa que a API devolveu (decisão do dono: é o desfazer rápido). O lápis
// e a lixeira (feature 09) editam e excluem com o alcance.
export default function Detalhe({ despesa, categoria, eu, users, onMudou, onExcluida, onFechar }: Props) {
  const [d, setD] = useState(despesa)
  const [cat, setCat] = useState(categoria)
  const [acao, setAcao] = useState<'separar' | 'pagar' | 'editar' | 'excluir' | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [desfazendo, setDesfazendo] = useState(false)
  // depois de agir, o botão tocado some: o foco vai para o passo a passo,
  // que diz o estado novo (a folha empilhada devolveria o foco a um botão
  // que já saiu da tela)
  const focarPassos = useRef(false)
  const passosRef = useRef<HTMLOListElement>(null)
  const id = useId()

  // sem dependências: roda depois de cada render e só age quando marcado
  useEffect(() => {
    if (!focarPassos.current) return
    focarPassos.current = false
    passosRef.current?.focus()
  })

  const pessoa = (userId: string) => users.find((u) => u.id === userId)
  const nomeDe = (userId: string) => pessoa(userId)?.name ?? userId
  const responsavel = pessoa(d.responsible_user_id)
  const efetiva = pessoa(d.effective_user_id)
  const atual = ORDEM[d.status]

  function mudou(nova: DespesaConta) {
    setD(nova)
    setAcao(null)
    setErro(null)
    focarPassos.current = true
    onMudou()
  }

  async function voltarUmPasso() {
    setDesfazendo(true)
    setErro(null)
    const r = await desfazer(d.id)
    setDesfazendo(false)
    if (r.ok) {
      mudou(r.despesa)
      return
    }
    setErro(mensagemErro(r.erro, 'desfazer'))
    // a despesa mudou no servidor: a lista de trás recarrega
    if (r.erro === 'conflito' || r.erro === 'not_found') onMudou()
  }

  const passos = [
    {
      nome: 'Pendente',
      texto: d.created_at
        ? `Criada em ${dataCurta(d.created_at)} com ${nomeDe(d.responsible_user_id)} como responsável.`
        : `${nomeDe(d.responsible_user_id)} é responsável.`,
    },
    {
      nome: 'Pagamento pendente',
      texto: d.reservation
        ? `${nomeDe(d.reservation.user_id)} separou ${formatarReais(d.reservation.amount)} em ${dataCurta(d.reservation.date)}. Separar é o pagamento de fato.`
        : 'Separe o dinheiro na conta conjunta. Separar é o pagamento de fato.',
    },
    {
      nome: 'Paga',
      texto: d.payment
        ? `Paga com ${formatarReais(d.payment.amount)} em ${dataCurta(d.payment.date)}.`
        : 'Registre quando a conta for quitada. Ela sai da lista.',
    },
  ]

  const icone = (
    <span className="ladrilho-com-selo">
      <Ladrilho cor={cat?.color ?? '#8790AD'} icone={cat?.icon ?? 'ellipsis'} />
      {efetiva && <Avatar nome={efetiva.name} cor={efetiva.color} tamanho={20} className="selo-avatar" decorativo />}
    </span>
  )

  return (
    <Folha
      titulo={nomeComParcela(d)}
      subtitulo={`${cat?.name ?? 'Sem categoria'} · ${FREQUENCIA[d.frequency]}`}
      icone={icone}
      acoes={
        <>
          <button type="button" className="botao-icone botao-circulo" aria-label="Editar" onClick={() => setAcao('editar')}>
            <Pencil size={20} aria-hidden="true" />
          </button>
          <button type="button" className="botao-icone botao-circulo" aria-label="Excluir" onClick={() => setAcao('excluir')}>
            <Trash2 size={20} aria-hidden="true" />
          </button>
        </>
      }
      onFechar={onFechar}
    >
      <div className="detalhe">
        <div className="detalhe-topo">
          <strong className="detalhe-valor" data-testid="detalhe-valor">
            {formatarReais(d.effective_amount)}
          </strong>
          {d.overdue && (
            <span className="chip-venceu">
              <CircleAlert size={18} aria-hidden="true" />
              Venceu em {dataCurta(d.date)}
            </span>
          )}
        </div>

        <div className="detalhe-chips">
          <span className="chip-pessoa">
            {responsavel && <Avatar nome={responsavel.name} cor={responsavel.color} tamanho={24} decorativo />}
            Responsável: {nomeDe(d.responsible_user_id)}
          </span>
          <span className="chip-pessoa destaque" style={efetiva ? { borderColor: efetiva.color, background: `${efetiva.color}2E` } : undefined}>
            {efetiva && <Avatar nome={efetiva.name} cor={efetiva.color} tamanho={24} decorativo />}
            <span>Conta para: {nomeDe(d.effective_user_id)}</span>
          </span>
        </div>

        <ol ref={passosRef} className="detalhe-passos" tabIndex={-1}>
          {passos.map((p, i) => {
            const situacao = i < atual || d.status === 'paid' ? 'feito' : i === atual ? 'atual' : 'futuro'
            return (
              <li key={p.nome} className={`passo passo-${situacao}`} aria-labelledby={`${id}-passo-${i}`}>
                <span className="passo-marca" aria-hidden="true">
                  {situacao === 'feito' ? <Check size={18} /> : i + 1}
                </span>
                <div>
                  <strong id={`${id}-passo-${i}`} className="passo-nome">
                    {p.nome}
                  </strong>
                  <p className="passo-texto">{p.texto}</p>
                </div>
              </li>
            )
          })}
        </ol>

        {erro && (
          <p className="campo-erro centro" role="alert">
            {erro}
          </p>
        )}

        {d.status === 'pending' && (
          <button type="button" className="botao-primario" onClick={() => setAcao('separar')}>
            {`Separar ${formatarReais(d.amount)}`}
          </button>
        )}
        {d.status === 'reserved' && (
          <button type="button" className="botao-pagar" onClick={() => setAcao('pagar')}>
            {`Pagar ${formatarReais(d.reservation?.amount ?? d.effective_amount)}`}
          </button>
        )}

        {d.status === 'reserved' && d.reservation && (
          <div className="detalhe-desfazer">
            <button type="button" className="botao-fantasma" disabled={desfazendo} onClick={() => void voltarUmPasso()}>
              <Undo2 size={20} aria-hidden="true" />
              Desfazer separação
            </button>
            <p className="detalhe-desfazer-nota">Volta para Pendente e tira {formatarReais(d.reservation.amount)} do saldo.</p>
          </div>
        )}
        {d.status === 'paid' && d.payment && (
          <div className="detalhe-desfazer">
            <button type="button" className="botao-fantasma" disabled={desfazendo} onClick={() => void voltarUmPasso()}>
              <Undo2 size={20} aria-hidden="true" />
              Desfazer pagamento
            </button>
            <p className="detalhe-desfazer-nota">Volta para Separada e devolve {formatarReais(d.payment.amount)} ao saldo.</p>
          </div>
        )}
      </div>

      {acao === 'separar' && <Separar despesa={d} eu={eu} users={users} onFeito={mudou} onFechar={() => setAcao(null)} onDesatualizada={onMudou} />}
      {acao === 'pagar' && <Pagar despesa={d} onFeito={mudou} onFechar={() => setAcao(null)} onDesatualizada={onMudou} />}
      {acao === 'editar' && (
        <FormDespesa
          eu={eu}
          users={users}
          today={d.date} // só o valor inicial da data, que a despesa já dá
          despesa={d}
          onSalvo={(nova, c) => {
            if (c) setCat(c)
            if (nova) mudou(nova)
          }}
          onFechar={() => setAcao(null)}
          onDesatualizada={onMudou}
        />
      )}
      {acao === 'excluir' && <ExcluirLancamento lancamento={d} onExcluida={onExcluida} onDesatualizada={onMudou} onFechar={() => setAcao(null)} />}
    </Folha>
  )
}
