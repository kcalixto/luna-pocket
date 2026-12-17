import {
  Baby, Banknote, Bike, BookOpen, Briefcase, Bus, Cake, Car, Coffee, CreditCard, Droplets, Dumbbell, Ellipsis, Film,
  Flame, Fuel, Gamepad2, Gift, GraduationCap, HandHeart, Hammer, HeartPulse, House, Landmark, Laptop, Lightbulb,
  Music, PartyPopper, PawPrint, PiggyBank, Pill, Pizza, Plane, Receipt, Scissors, Shirt, ShoppingBag, ShoppingCart,
  Smartphone, Sofa, Sparkles, Sprout, Stethoscope, Tv, Utensils, Wallet, Wifi, Wine, Wrench, Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import opcoes from '../../../backend/internal/category/options.json'

// As listas aceitas moram no backend (internal/category/options.json), que
// valida; aqui só damos rosto (componente) e nome em pt-BR a cada uma.

const NOMES_CORES: Record<string, string> = {
  '#7C9CFF': 'Azul',
  '#4FC3D9': 'Ciano',
  '#F5C46B': 'Amarelo',
  '#C79BFF': 'Lilás',
  '#E58FD6': 'Rosa',
  '#F59E8B': 'Salmão',
  '#F28B8B': 'Vermelho',
  '#9BD27A': 'Verde',
  '#8BE0A4': 'Menta',
  '#8FD3FF': 'Céu',
}

const ROSTOS: Record<string, [LucideIcon, string]> = {
  house: [House, 'Casa'],
  lightbulb: [Lightbulb, 'Lâmpada'],
  zap: [Zap, 'Energia'],
  droplets: [Droplets, 'Água'],
  flame: [Flame, 'Gás'],
  wifi: [Wifi, 'Internet'],
  smartphone: [Smartphone, 'Celular'],
  wrench: [Wrench, 'Manutenção'],
  hammer: [Hammer, 'Reforma'],
  sofa: [Sofa, 'Móveis'],
  'shopping-cart': [ShoppingCart, 'Mercado'],
  'shopping-bag': [ShoppingBag, 'Compras'],
  utensils: [Utensils, 'Restaurante'],
  coffee: [Coffee, 'Café'],
  pizza: [Pizza, 'Delivery'],
  wine: [Wine, 'Bebidas'],
  car: [Car, 'Carro'],
  fuel: [Fuel, 'Combustível'],
  bus: [Bus, 'Transporte'],
  bike: [Bike, 'Bicicleta'],
  plane: [Plane, 'Viagem'],
  'heart-pulse': [HeartPulse, 'Saúde'],
  pill: [Pill, 'Remédios'],
  stethoscope: [Stethoscope, 'Médico'],
  dumbbell: [Dumbbell, 'Academia'],
  'paw-print': [PawPrint, 'Pets'],
  baby: [Baby, 'Bebê'],
  'graduation-cap': [GraduationCap, 'Educação'],
  'book-open': [BookOpen, 'Livros'],
  shirt: [Shirt, 'Roupas'],
  scissors: [Scissors, 'Beleza'],
  tv: [Tv, 'TV'],
  film: [Film, 'Cinema'],
  music: [Music, 'Música'],
  'gamepad-2': [Gamepad2, 'Jogos'],
  'party-popper': [PartyPopper, 'Festa'],
  gift: [Gift, 'Presentes'],
  cake: [Cake, 'Aniversário'],
  briefcase: [Briefcase, 'Trabalho'],
  laptop: [Laptop, 'Computador'],
  wallet: [Wallet, 'Carteira'],
  'piggy-bank': [PiggyBank, 'Poupança'],
  banknote: [Banknote, 'Dinheiro'],
  'credit-card': [CreditCard, 'Cartão'],
  receipt: [Receipt, 'Conta'],
  landmark: [Landmark, 'Banco'],
  sprout: [Sprout, 'Plantas'],
  sparkles: [Sparkles, 'Limpeza'],
  'hand-heart': [HandHeart, 'Doação'],
  ellipsis: [Ellipsis, 'Outros'],
}

export type OpcaoIcone = { nome: string; Icone: LucideIcon; rotulo: string }

export const CORES: readonly string[] = opcoes.colors

export const ICONES: readonly OpcaoIcone[] = opcoes.icons.map((nome) => {
  const [Icone, rotulo] = ROSTOS[nome] ?? [Ellipsis, '']
  return { nome, Icone, rotulo }
})

export function iconeDe(nome: string): LucideIcon {
  return ROSTOS[nome]?.[0] ?? Ellipsis
}

export function nomeDaCor(cor: string): string {
  return NOMES_CORES[cor] ?? cor
}
