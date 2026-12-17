import paleta from '../../../backend/internal/auth/colors.json'

// A paleta aceita mora no backend (internal/auth/colors.json), que valida;
// aqui só damos nome em pt-BR para o leitor de tela.
const NOMES: Record<string, string> = {
  '#8E7CFF': 'Lavanda',
  '#F28DB2': 'Rosa',
  '#5FD4C4': 'Verde-água',
  '#7FB2FF': 'Azul',
  '#F3D58A': 'Amarelo',
  '#8BE0A4': 'Verde',
  '#FF9F5A': 'Laranja',
  '#A9B2CC': 'Cinza',
}

export const CORES_PERFIL: readonly string[] = paleta.colors

export function nomeDaCorPerfil(cor: string): string {
  return NOMES[cor] ?? cor
}
