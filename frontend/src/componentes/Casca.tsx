import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import type { Me, User } from '../api/auth'
import type { Tipo } from '../api/despesas'
import { ouvirVolta } from '../conexao'
import { mesDe } from '../mes'
import Ajustes from '../telas/Ajustes'
import Despesas from '../telas/despesas/Despesas'
import FormDespesa from '../telas/despesa/FormDespesa'
import FormSaque from '../telas/saque/FormSaque'
import Gestao from '../telas/gestao/Gestao'
import Graficos from '../telas/graficos/Graficos'
import Historico from '../telas/historico/Historico'
import Home from '../telas/home/Home'
import Mensal from '../telas/Mensal'
import Avatar from './Avatar'
import BarraAbas from './BarraAbas'
import FaixaConexao from './FaixaConexao'
import NovoLancamento from './NovoLancamento'
import PilulaSaldo from './PilulaSaldo'

type Props = { me: Me; onPerfilSalvo: (u: User) => void; onSair: () => void }

// O app depois do login: as abas com URL própria, o "+" e o mês escolhido,
// que é um só para Home, Gestão e Gráficos e sempre começa no mês atual.
export default function Casca({ me, onPerfilSalvo, onSair }: Props) {
  const mesAtual = mesDe(me.today)
  const [mes, setMes] = useState(mesAtual)
  const [novo, setNovo] = useState(false)
  // o formulário aberto pelo "+": despesa, receita (FormDespesa) ou saque (FormSaque)
  const [form, setForm] = useState<Tipo | 'saque' | null>(null)
  // sobe a cada lançamento salvo: as listas recarregam
  const [versao, setVersao] = useState(0)
  // sobe a cada ação nas listas da Home e da Gestão (separar, pagar, restituir...): a pílula relê o saldo
  const [mudancas, setMudancas] = useState(0)
  // sobe a cada categoria criada dentro de um lançamento (feature 24): a lista
  // de Ajustes relê, mesmo que o lançamento seja cancelado
  const [categoriasNovas, setCategoriasNovas] = useState(0)
  // o modo seleção da Home (feature 22) está aberto: o "+" sai da barra de abas
  const [selecionando, setSelecionando] = useState(false)
  const propsMes = { mes, mesAtual, onMudarMes: setMes }
  // a home aberta (feature 12) fica aqui para a volta da tela de Despesas
  // cair nela (feature 23); fora da Home e da tela de Despesas dela, volta a
  // ser a minha: trocar de aba e voltar abre a minha home (spec 12)
  const [pessoaHome, setPessoaHome] = useState(me.user.id)
  const { pathname } = useLocation()
  if (pessoaHome !== me.user.id && pathname !== '/' && pathname !== '/despesas') setPessoaHome(me.user.id)
  const pessoa = me.users.find((u) => u.id === pessoaHome) ?? me.user
  const propsDespesas = {
    ...propsMes,
    eu: me.user,
    users: me.users,
    today: me.today,
    versao,
    onMudou: () => setMudancas((n) => n + 1),
    onSelecionando: setSelecionando,
  }

  // a conexão voltou: as telas abertas recarregam, como depois de um lançamento
  useEffect(() => ouvirVolta(() => setVersao((v) => v + 1)), [])

  return (
    <div className="casca">
      <FaixaConexao />
      <main className="casca-conteudo">
        <Routes>
          <Route
            path="/"
            element={
              <Mensal {...propsMes} direita={<PilulaSaldo versao={versao + mudancas} />}>
                <Home
                  mes={mes}
                  eu={me.user}
                  users={me.users}
                  today={me.today}
                  versao={versao}
                  onNovo={() => setNovo(true)}
                  onMudou={() => setMudancas((n) => n + 1)}
                  onSelecionando={setSelecionando}
                  pessoaId={pessoa.id}
                  onPessoa={setPessoaHome}
                />
              </Mensal>
            }
          />
          <Route
            path="/gestao"
            element={
              <Mensal
                {...propsMes}
                titulo="Gestão"
                direita={
                  <span className="avatares-sobrepostos">
                    {me.users.map((u) => (
                      <Avatar key={u.id} nome={u.name} cor={u.color} tamanho={32} />
                    ))}
                  </span>
                }
              >
                <Gestao mes={mes} eu={me.user} users={me.users} today={me.today} versao={versao} onMudou={() => setMudancas((n) => n + 1)} />
              </Mensal>
            }
          />
          <Route path="/despesas" element={<Despesas origem="home" pessoa={pessoa} {...propsDespesas} />} />
          <Route path="/gestao/despesas" element={<Despesas origem="gestao" {...propsDespesas} />} />
          <Route
            path="/gestao/historico"
            element={<Historico eu={me.user} users={me.users} today={me.today} versao={versao} onMudou={() => setMudancas((n) => n + 1)} />}
          />
          <Route
            path="/graficos"
            element={
              <Mensal {...propsMes} titulo="Gráficos">
                <Graficos mes={mes} eu={me.user} users={me.users} today={me.today} versao={versao} onMudou={() => setMudancas((n) => n + 1)} />
              </Mensal>
            }
          />
          <Route path="/ajustes" element={<Ajustes me={me} versao={versao + categoriasNovas} onPerfilSalvo={onPerfilSalvo} onSair={onSair} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <BarraAbas onNovo={() => setNovo(true)} semMais={selecionando} />
      {novo && (
        <NovoLancamento
          onEscolher={(tipo) => {
            setNovo(false)
            setForm(tipo)
          }}
          onFechar={() => setNovo(false)}
        />
      )}
      {form === 'saque' && (
        <FormSaque
          eu={me.user}
          users={me.users}
          today={me.today}
          onSalvo={() => {
            setForm(null)
            setVersao((v) => v + 1)
          }}
          onFechar={() => setForm(null)}
          onCategoriaNova={() => setCategoriasNovas((n) => n + 1)}
        />
      )}
      {form && form !== 'saque' && (
        <FormDespesa
          key={form}
          tipo={form}
          eu={me.user}
          users={me.users}
          today={me.today}
          onSalvo={() => {
            setForm(null)
            setVersao((v) => v + 1)
          }}
          onFechar={() => setForm(null)}
          onCategoriaNova={() => setCategoriasNovas((n) => n + 1)}
        />
      )}
    </div>
  )
}
