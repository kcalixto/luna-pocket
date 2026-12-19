import { describe, expect, it } from 'vitest'
import css from './app.css?raw'

// A Folha é uma coluna flex com altura máxima e rola inteira. Um filho com
// overflow (a lista de categorias tem overflow: hidden para os cantos) perde
// o min-height automático e encolhe até caber: o conteúdo some cortado e a
// folha não tem o que rolar (no celular, o dedo rolava o fundo). Nenhum filho
// encolhe, e a rolagem da folha não passa para o que está atrás.
function corpoDe(seletor: string): string {
  const semComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const regras = [...semComentarios.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  return regras
    .filter(([, sel]) => sel!.split(',').some((s) => s.trim() === seletor))
    .map(([, , corpo]) => corpo)
    .join(';')
}

describe('rolagem da Folha', () => {
  it('nenhum filho da folha encolhe (a folha é quem rola)', () => {
    expect(corpoDe('.folha > *')).toMatch(/flex-shrink:\s*0/)
  })

  it('a rolagem não vaza para o fundo', () => {
    expect(corpoDe('.folha')).toMatch(/overscroll-behavior:\s*contain/)
  })
})
