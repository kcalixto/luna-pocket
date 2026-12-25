import { describe, expect, it } from 'vitest'
import { ordenar } from './ordem'

const cat = (name: string) => ({ id: name, name, color: '#7C9CFF', icon: 'house', count: 0 })

describe('ordenar categorias', () => {
  it('por nome em pt-BR, com a nova no lugar dela, sem mexer na lista recebida', () => {
    const lista = ['Moradia', 'Contas da casa', 'Mercado', 'Móveis', 'Lazer', 'Pets', 'Saúde', 'Presentes', 'Salário', 'Freela', 'Carro'].map(cat)
    expect(ordenar(lista).map((c) => c.name)).toEqual([
      'Carro',
      'Contas da casa',
      'Freela',
      'Lazer',
      'Mercado',
      'Moradia',
      'Móveis',
      'Pets',
      'Presentes',
      'Salário',
      'Saúde',
    ])
    expect(lista[0]!.name).toBe('Moradia')
  })

  it('acento e maiúscula não mudam a ordem', () => {
    expect(ordenar(['Viagem', 'academia', 'Água', 'Bebê'].map(cat)).map((c) => c.name)).toEqual(['academia', 'Água', 'Bebê', 'Viagem'])
  })
})
