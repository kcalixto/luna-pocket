import { describe, expect, it } from 'vitest'
import paleta from '../../../backend/internal/auth/colors.json'
import { CORES_PERFIL, nomeDaCorPerfil } from './cores'

describe('cores do perfil', () => {
  it('usa a paleta do backend (fonte única)', () => {
    expect(CORES_PERFIL).toEqual(paleta.colors)
    expect(CORES_PERFIL).toHaveLength(8)
  })

  it('toda cor tem nome em pt-BR', () => {
    expect(CORES_PERFIL.filter((c) => nomeDaCorPerfil(c) === c)).toEqual([])
    expect(CORES_PERFIL.map(nomeDaCorPerfil)).toEqual(['Lavanda', 'Rosa', 'Verde-água', 'Azul', 'Amarelo', 'Verde', 'Laranja', 'Cinza'])
  })
})
