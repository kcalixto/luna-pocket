import { formatarReais } from '../../dinheiro'

// "−R$ 10,00" com o sinal de menos tipográfico (06-decisoes.md: a sobra
// negativa vem com "−"); positivo sai sem sinal
export function comSinal(centavos: number): string {
  return centavos < 0 ? `−${formatarReais(-centavos)}` : formatarReais(centavos)
}

// "+R$ 37,40" ou "−R$ 12,60": as parcelas da composição do saldo (Gestão, 13),
// em que a sobra de contas pagas pode ficar negativa (pagar mais que o separado)
export function sempreComSinal(centavos: number): string {
  return centavos < 0 ? comSinal(centavos) : `+${formatarReais(centavos)}`
}
