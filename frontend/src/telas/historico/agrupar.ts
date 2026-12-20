import type { ItemHistorico } from '../../api/historico'
import { nomeMes } from '../../mes'

export type Dia = { data: string; rotulo: string; itens: ItemHistorico[] }
export type GrupoMes = { mes: string; rotulo: string; dias: Dia[] }

const DIA = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const utc = (data: string) => new Date(`${data}T00:00:00Z`)

// "Hoje", "Ontem" ou "seg., 14 de dez."; o hoje vem do /api/me (ADR 0004)
export function rotuloDia(data: string, today: string): string {
  if (data === today) return 'Hoje'
  const ontem = utc(today)
  ontem.setUTCDate(ontem.getUTCDate() - 1)
  if (data === ontem.toISOString().slice(0, 10)) return 'Ontem'
  return DIA.format(utc(data))
}

function rotuloMesHistorico(mes: string): string {
  const nome = nomeMes(mes)
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${mes.slice(0, 4)}`
}

// Agrupa a lista (já na ordem da API, mais recente primeiro) por mês e, dentro
// dele, por dia. As páginas carregadas vão juntas: um dia que continua na
// página seguinte fica num cabeçalho só.
export function agrupar(itens: ItemHistorico[], today: string): GrupoMes[] {
  const grupos: GrupoMes[] = []
  for (const item of itens) {
    const mes = item.date.slice(0, 7)
    let g = grupos[grupos.length - 1]
    if (g?.mes !== mes) {
      g = { mes, rotulo: rotuloMesHistorico(mes), dias: [] }
      grupos.push(g)
    }
    let d = g.dias[g.dias.length - 1]
    if (d?.data !== item.date) {
      d = { data: item.date, rotulo: rotuloDia(item.date, today), itens: [] }
      g.dias.push(d)
    }
    d.itens.push(item)
  }
  return grupos
}
