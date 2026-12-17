import { describe, expect, it } from 'vitest'
import opcoes from '../../../backend/internal/category/options.json'
import { CORES, ICONES, iconeDe, nomeDaCor } from './opcoes'

describe('opções de categoria', () => {
  it('usa as listas do backend (fonte única)', () => {
    expect(CORES).toEqual(opcoes.colors)
    expect(ICONES.map((i) => i.nome)).toEqual(opcoes.icons)
  })

  it('todo ícone tem componente Lucide e rótulo em pt-BR', () => {
    expect(ICONES.filter((i) => !i.Icone || i.rotulo === '').map((i) => i.nome)).toEqual([])
  })

  it('toda cor tem nome', () => {
    expect(CORES.filter((c) => nomeDaCor(c) === c)).toEqual([])
  })

  it('ícone desconhecido cai num genérico em vez de quebrar', () => {
    expect(iconeDe('nao-existe')).toBe(iconeDe('ellipsis'))
  })
})
