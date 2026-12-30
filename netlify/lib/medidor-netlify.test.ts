/** Guarda e leitura no Netlify Blobs (loja de mentira, em memória). Rodar: npx tsx --test <este arquivo> */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'

import { lerVisitas, receberVisitas, type ConfigMedidor, type Loja } from './medidor-netlify'
import { diaSP } from './visitas'

const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36'
const cfg: ConfigMedidor = { sistema: 'teste', acoes: { clique_whatsapp: 'WhatsApp' }, hosts: ['meusite.com'], rotulosResultados: { reservas: 'Reservas' }, resultados: async () => [{ dia: diaSP(), id: 'reservas', n: 1 }] }

function memoria() {
  const m = new Map<string, string>()
  const loja: Loja = {
    async setJSON(k, v) { await new Promise((r) => setTimeout(r, Math.random() * 5)); m.set(k, JSON.stringify(v)) },
    async get(k) { return m.has(k) ? JSON.parse(m.get(k)!) : null },
    async list({ prefix }) { return { blobs: [...m.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key })) } },
    async delete(k) { m.delete(k) },
  }
  return { m, loja: () => loja }
}
const post = (corpo: unknown, ua = PC) => new Request('https://meusite.com/api/visitas', { method: 'POST', headers: { 'user-agent': ua, 'content-type': 'text/plain' }, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) })
const lote = (s: string) => ({ s: s.repeat(32), o: {}, e: [{ t: 'visita', p: '/' }, { t: 'pagina', p: '/' }, { t: 'clique_whatsapp', p: '/' }] })
function get(de: string, ate: string, segredo: string, mexer = '') {
  const ts = String(Date.now())
  const a = createHmac('sha256', segredo).update(`${ts}.GET./ritmo/visitas?de=${de}&ate=${ate}`).digest('hex')
  return new Request(`https://meusite.com/api/ritmo/visitas?de=${de}&ate=${ate}`, { headers: { 'x-ritmo-timestamp': ts, 'x-ritmo-assinatura': mexer || a } })
}
const SEGREDO = 'x'.repeat(40)

test('40 envios ao mesmo tempo: nenhum se perde', async () => {
  process.env.RITMO_VISITAS_SEGREDO = SEGREDO
  const { m, loja } = memoria()
  const r = await Promise.all(Array.from({ length: 40 }, (_, i) => receberVisitas(post(lote(i % 2 ? 'a' : 'b')), loja, cfg)))
  assert.ok(r.every((x) => x.status === 204))
  assert.equal(m.size, 40)
  const j: any = await (await lerVisitas(get(diaSP(), diaSP(), SEGREDO), loja, cfg)).json()
  assert.equal(j.versao, 1)
  assert.equal(j.medindoDesde, diaSP())
  assert.deepEqual([j.dias[0].visitas, j.dias[0].pessoas, j.dias[0].acoes.clique_whatsapp, j.dias[0].paginas['/'], j.dias[0].resultados.reservas], [40, 2, 40, 40, 1])
})

test('robô não grava; lixo 400; corpo grande 413; GET no coletor 405', async () => {
  const { m, loja } = memoria()
  assert.equal((await receberVisitas(post(lote('a'), 'Googlebot/2.1 (+http://g.co)'), loja, cfg)).status, 204)
  assert.equal((await receberVisitas(post('{oi'), loja, cfg)).status, 400)
  assert.equal((await receberVisitas(post('x'.repeat(9000)), loja, cfg)).status, 413)
  assert.equal((await receberVisitas(new Request('https://x.com/api/visitas'), loja, cfg)).status, 405)
  assert.equal(m.size, 0)
})

test('guarda fora do ar: responde 204 mesmo assim', async () => {
  const quebrada = () => { throw new Error('fora') }
  assert.equal((await receberVisitas(post(lote('a')), quebrada, cfg)).status, 204)
})

test('leitura: sem segredo 404, assinatura errada 401, período ruim 400', async () => {
  const { loja } = memoria()
  delete process.env.RITMO_VISITAS_SEGREDO
  assert.equal((await lerVisitas(get(diaSP(), diaSP(), SEGREDO), loja, cfg)).status, 404)
  process.env.RITMO_VISITAS_SEGREDO = SEGREDO
  assert.equal((await lerVisitas(get(diaSP(), diaSP(), 'outro'.repeat(8)), loja, cfg)).status, 401)
  assert.equal((await lerVisitas(get(diaSP(), diaSP(), SEGREDO, '0'.repeat(64)), loja, cfg)).status, 401)
  assert.equal((await lerVisitas(get('2026-02-30', '2026-03-01', SEGREDO), loja, cfg)).status, 400)
})

test('dia fechado vira resumo, lote atrasado entra, e o velho demais é apagado', async () => {
  process.env.RITMO_VISITAS_SEGREDO = SEGREDO
  const { m, loja } = memoria()
  const linha = (dia: string) => [{ dia, tipo: 'visita', sessao: 'a'.repeat(32), caminho: '/', origem: 'direto', dispositivo: 'celular' }]
  await loja().setJSON('lote/2026-12-10/a', linha('2026-12-10'))
  await loja().setJSON('lote/2025-01-01/a', linha('2025-01-01'))
  const agora = new Date('2026-12-29T12:00:00Z')
  const ler = async () => (await (await lerVisitas(get('2026-12-01', '2026-12-29', SEGREDO), loja, { ...cfg, resultados: undefined }, agora)).json()) as any
  assert.equal((await ler()).dias[0].visitas, 1)
  assert.ok(m.has('resumo/2026-12-10'))
  assert.ok(!m.has('lote/2025-01-01/a'))
  assert.equal((await ler()).dias[0].visitas, 1, 'pelo resumo, sem contar em dobro')
  await loja().setJSON('lote/2026-12-10/b', linha('2026-12-10'))
  assert.equal((await ler()).dias[0].visitas, 2)
  assert.equal((await ler()).medindoDesde, '2026-12-10')
})
