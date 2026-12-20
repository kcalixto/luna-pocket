import { describe, expect, it } from 'vitest'
import { agrupar, rotuloDia } from './agrupar'
import { ITENS } from './fixtures-teste'

describe('rotuloDia', () => {
  it('Hoje, Ontem e "seg., 14 de dez." (o hoje vem do /api/me)', () => {
    expect(rotuloDia('2026-12-16', '2026-12-16')).toBe('Hoje')
    expect(rotuloDia('2026-12-15', '2026-12-16')).toBe('Ontem')
    expect(rotuloDia('2026-12-14', '2026-12-16')).toBe('seg., 14 de dez.')
    expect(rotuloDia('2026-11-30', '2026-12-01')).toBe('Ontem')
    expect(rotuloDia('2025-12-31', '2026-01-01')).toBe('Ontem')
  })
})

describe('agrupar (feature 18)', () => {
  it('por mês e, dentro dele, por dia, na ordem da API', () => {
    const grupos = agrupar(ITENS, '2026-12-16')
    expect(grupos.map((g) => g.rotulo)).toEqual(['Dezembro de 2026', 'Novembro de 2026'])
    expect(grupos[0]!.dias.map((d) => d.rotulo)).toEqual([
      'Hoje',
      'dom., 13 de dez.',
      'sáb., 12 de dez.',
      'qui., 10 de dez.',
      'qua., 9 de dez.',
      'ter., 8 de dez.',
      'dom., 6 de dez.',
      'sáb., 5 de dez.',
      'qua., 2 de dez.',
      'ter., 1 de dez.',
    ])
    // 02/12 tem duas transações num só dia
    expect(grupos[0]!.dias[8]!.itens.map((i) => i.id)).toEqual(['tx-condominio-reservation', 'tx-farmacia-withdrawal'])
    expect(grupos[1]!.dias.map((d) => d.itens.length)).toEqual([1, 1])
  })

  it('páginas juntas: o dia que continua na página nova não ganha outro cabeçalho', () => {
    const p1 = ITENS.slice(0, 9) // termina em 02/12, na separação do Condomínio
    const p2 = ITENS.slice(9)
    const grupos = agrupar([...p1, ...p2], '2026-12-16')
    const dias = grupos.flatMap((g) => g.dias.map((d) => d.data))
    expect(dias).toEqual([...new Set(dias)])
    expect(grupos[0]!.dias.find((d) => d.data === '2026-12-02')!.itens).toHaveLength(2)
  })

  it('vazio: nenhum grupo', () => {
    expect(agrupar([], '2026-12-16')).toEqual([])
  })
})
