import type { Categoria } from '../api/categorias'

const porNome = new Intl.Collator('pt-BR', { sensitivity: 'base' })

// A API devolve na ordem do id; na tela a lista é sempre por nome
export const ordenar = (l: Categoria[]) => [...l].sort((a, b) => porNome.compare(a.name, b.name))
