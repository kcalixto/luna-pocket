import avatar from 'animal-avatar-generator'
import { useMemo } from 'react'

type Props = {
  nome: string
  cor: string
  tamanho: number
  // o nome já está escrito ao lado: o avatar some para o leitor de tela
  decorativo?: boolean
  // nome acessível no lugar do nome da pessoa (ex.: "Conta para UserA")
  rotulo?: string
  className?: string
}

// O nome é a seed (muda o nome, muda o animal, de propósito) e a cor é o
// fundo. A biblioteca devolve uma string SVG: vira data URI num <img>, nunca
// HTML injetado. Versão exata no package.json para o animal não mudar.
export default function Avatar({ nome, cor, tamanho, decorativo = false, rotulo, className }: Props) {
  const src = useMemo(
    () => `data:image/svg+xml,${encodeURIComponent(avatar(nome, { size: tamanho, backgroundColors: [cor] }))}`,
    [nome, cor, tamanho],
  )
  return (
    <img
      className={className ? `avatar ${className}` : 'avatar'}
      src={src}
      alt={decorativo ? '' : (rotulo ?? nome)}
      width={tamanho}
      height={tamanho}
    />
  )
}
