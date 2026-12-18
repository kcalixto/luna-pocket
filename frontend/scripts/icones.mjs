// Uso único (feature 16): gera os ícones PNG do PWA a partir da lua do
// public/lua.svg, sem dependência. A lua do Lucide ("moon", viewBox 24) é um
// disco de raio 9 em (12, 12) menos um disco de raio 6 em (17, 7); aqui ela é
// desenhada com antisserrilhado (4×4 amostras por pixel) sobre o fundo do app.
//   node frontend/scripts/icones.mjs   → frontend/public/icones/*.png
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const FUNDO = [0x0b, 0x10, 0x20] // #0B1020, o fundo do app
const LUA = [0xf3, 0xd5, 0x8a] // #F3D58A, a cor "lua" do design system
const SAIDA = join(dirname(fileURLToPath(import.meta.url)), '../public/icones')

// lado: tamanho do PNG; diametro: o disco da lua, em fração do lado
function icone(lado, diametro) {
  const escala = (lado * diametro) / 18 // 18 = diâmetro do disco no viewBox 24
  const dentro = (x, y) => {
    // pixel → coordenadas do viewBox, com o disco no centro do ícone
    const u = 12 + (x - lado / 2) / escala
    const v = 12 + (y - lado / 2) / escala
    return (u - 12) ** 2 + (v - 12) ** 2 <= 81 && (u - 17) ** 2 + (v - 7) ** 2 > 36
  }
  const linhas = []
  for (let y = 0; y < lado; y++) {
    const linha = Buffer.alloc(1 + lado * 3) // filtro 0 + RGB
    for (let x = 0; x < lado; x++) {
      let n = 0
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (dentro(x + (i + 0.5) / 4, y + (j + 0.5) / 4)) n++
      const a = n / 16
      for (let c = 0; c < 3; c++) linha[1 + x * 3 + c] = Math.round(FUNDO[c] * (1 - a) + LUA[c] * a)
    }
    linhas.push(linha)
  }
  return png(lado, Buffer.concat(linhas))
}

const TABELA = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = TABELA[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function bloco(tipo, dados) {
  const t = Buffer.from(tipo, 'ascii')
  const tam = Buffer.alloc(4)
  tam.writeUInt32BE(dados.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([t, dados])))
  return Buffer.concat([tam, t, dados, crc])
}
function png(lado, pixels) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(lado, 0)
  ihdr.writeUInt32BE(lado, 4)
  ihdr[8] = 8 // bits por canal
  ihdr[9] = 2 // RGB, opaco
  const assinatura = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return Buffer.concat([assinatura, bloco('IHDR', ihdr), bloco('IDAT', deflateSync(pixels, { level: 9 })), bloco('IEND', Buffer.alloc(0))])
}

// "any": a lua com folga; maskable: dentro da área segura (círculo de 80%)
const ICONES = [
  ['icone-192.png', 192, 0.62],
  ['icone-512.png', 512, 0.62],
  ['icone-maskable-512.png', 512, 0.5],
  ['apple-touch-icon.png', 180, 0.6],
]
for (const [nome, lado, diametro] of ICONES) writeFileSync(join(SAIDA, nome), icone(lado, diametro))
console.log(`ícones em ${SAIDA}`)
