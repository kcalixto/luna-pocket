import { describe, expect, it } from 'vitest'
import css from './app.css?raw'

// 07-aceite.md (Interface): "Sem animação com prefers-reduced-motion". Toda
// regra que anima (animation ou transition) precisa ser desligada num bloco
// @media (prefers-reduced-motion: reduce) com o mesmo seletor.
function blocosReduzidos(texto: string): { reduzidos: string[]; resto: string } {
  const reduzidos: string[] = []
  let resto = ''
  let i = 0
  const marca = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{/g
  for (let m = marca.exec(texto); m; m = marca.exec(texto)) {
    resto += texto.slice(i, m.index)
    let nivel = 1
    let j = m.index + m[0].length
    while (nivel > 0) {
      if (texto[j] === '{') nivel++
      else if (texto[j] === '}') nivel--
      j++
    }
    reduzidos.push(texto.slice(m.index + m[0].length, j - 1))
    i = j
    marca.lastIndex = j
  }
  return { reduzidos, resto: resto + texto.slice(i) }
}

function regras(texto: string) {
  return [...texto.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, corpo]) => ({
    seletores: sel!.split(',').map((s) => s.trim()),
    corpo: corpo!,
  }))
}

describe('sem animação com prefers-reduced-motion', () => {
  const semComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const { reduzidos, resto } = blocosReduzidos(semComentarios)
  const desligados = new Set(
    reduzidos.flatMap((b) =>
      regras(b)
        .filter((r) => /(animation|transition):\s*none/.test(r.corpo))
        .flatMap((r) => r.seletores),
    ),
  )

  it('acha as regras que animam (o teste não está vazio)', () => {
    expect(regras(resto).filter((r) => /(^|;|\s)(animation|transition):\s*(?!none)/.test(r.corpo)).length).toBeGreaterThan(3)
  })

  it('toda regra que anima é desligada no bloco reduce', () => {
    const animados = regras(resto)
      .filter((r) => /(^|;|\s)(animation|transition):\s*(?!none)/.test(r.corpo))
      .flatMap((r) => r.seletores)
    expect(animados.filter((s) => !desligados.has(s))).toEqual([])
  })
})
