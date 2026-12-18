import { formatarReais } from '../../dinheiro'

// "−R$ 10,00" com o sinal de menos tipográfico (06-decisoes.md: a sobra
// negativa vem com "−"); positivo sai sem sinal
export function comSinal(centavos: number): string {
  return centavos < 0 ? `−${formatarReais(-centavos)}` : formatarReais(centavos)
}
