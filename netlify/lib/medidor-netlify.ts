/**
 * Medidor de visitas nos sites Netlify: recebe o lote e responde a Ritmo, guardando em Netlify Blobs.
 * Igual em todos os sites Netlify do squad. A regra (robô, origem, caminho, assinatura, formato) é a de visitas.ts.
 *
 * Gravação: um blob por lote recebido (chave própria), então dois envios ao mesmo tempo nunca se apagam.
 * Leitura: soma os lotes por dia. Dia já fechado (antes de ontem) ganha um resumo pronto, refeito se aparecer
 * lote que ele não contou. Lotes com mais de 13 meses são apagados aos poucos.
 */
import {
  assinaturaValida,
  diaSP,
  lerLote,
  montarResposta,
  periodoValido,
  RETENCAO_MESES,
  type EntradaResposta,
  type EventoVisita,
  type LinhaAgrupada,
} from './visitas'

/** O pedaço do Store do @netlify/blobs que o medidor usa. */
export interface Loja {
  setJSON(chave: string, valor: unknown): Promise<unknown>
  get(chave: string, opcoes: { type: 'json' }): Promise<any>
  list(opcoes: { prefix: string }): Promise<{ blobs: { key: string }[] }>
  delete(chave: string): Promise<unknown>
}

export interface ConfigMedidor {
  sistema: string
  /** Nomes de ação aceitos (além de visita e pagina) e o texto de cada um. */
  acoes: Record<string, string>
  /** Domínios do próprio site (não contam como origem). */
  hosts: string[]
  rotulosResultados?: Record<string, string>
  /** O que o negócio sabe por conta própria (reservas, pedidos), por dia. Sem valores. */
  resultados?: () => Promise<EntradaResposta['resultados']>
}

const MAX_CORPO = 8 * 1024
const LER_JUNTOS = 40
const APAGAR_POR_LEITURA = 200

const vazio = (status: number) => new Response(null, { status })
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function receberVisitas(req: Request, loja: () => Loja, cfg: ConfigMedidor): Promise<Response> {
  if (req.method !== 'POST') return vazio(405)
  if (Number(req.headers.get('content-length') ?? 0) > MAX_CORPO) return vazio(413)
  const corpo = await req.text()
  if (corpo.length > MAX_CORPO) return vazio(413)
  const linhas = lerLote(corpo, req.headers.get('user-agent') ?? '', Object.keys(cfg.acoes), cfg.hosts)
  if (!linhas) return json(400, { erro: 'lote_invalido' })
  try {
    if (linhas.length) await loja().setJSON(`lote/${linhas[0]!.dia}/${Date.now().toString(36)}-${crypto.randomUUID()}`, linhas)
  } catch (err) {
    console.warn('[visitas] não gravou o lote', err)
  }
  return vazio(204)
}

function agrupar(eventos: (EventoVisita | LinhaAgrupada)[]): LinhaAgrupada[] {
  const soma = new Map<string, LinhaAgrupada>()
  for (const e of eventos) {
    const chave = JSON.stringify([e.dia, e.tipo, e.sessao, e.caminho, e.origem, e.dispositivo])
    const n = 'n' in e ? e.n : 1
    const atual = soma.get(chave)
    if (atual) atual.n += n
    else soma.set(chave, { dia: e.dia, tipo: e.tipo, sessao: e.sessao, caminho: e.caminho, origem: e.origem, dispositivo: e.dispositivo, n })
  }
  return [...soma.values()]
}

async function emBlocos<T, R>(itens: T[], f: (x: T) => Promise<R>): Promise<R[]> {
  const saida: R[] = []
  for (let i = 0; i < itens.length; i += LER_JUNTOS) saida.push(...(await Promise.all(itens.slice(i, i + LER_JUNTOS).map(f))))
  return saida
}

async function linhasDoDia(loja: Loja, dia: string, chaves: string[], fechado: boolean): Promise<LinhaAgrupada[]> {
  if (fechado) {
    const resumo = await loja.get(`resumo/${dia}`, { type: 'json' })
    if (resumo && resumo.lotes >= chaves.length) return resumo.linhas
  }
  const lotes = await emBlocos(chaves, (k) => loja.get(k, { type: 'json' }))
  const linhas = agrupar(lotes.flatMap((l) => (Array.isArray(l) ? l : [])))
  if (fechado && lotes.every(Boolean)) await loja.setJSON(`resumo/${dia}`, { lotes: chaves.length, linhas }).catch(() => {})
  return linhas
}

async function coletar(loja: Loja, de: string, ate: string, agora: Date) {
  const { blobs } = await loja.list({ prefix: 'lote/' })
  const porDia = new Map<string, string[]>()
  for (const { key } of blobs) {
    const dia = key.split('/')[1]!
    let lista = porDia.get(dia)
    if (!lista) porDia.set(dia, (lista = []))
    lista.push(key)
  }
  const limite = new Date(agora)
  limite.setUTCMonth(limite.getUTCMonth() - RETENCAO_MESES)
  const maisVelho = diaSP(limite)
  const velhos = [...porDia].filter(([d]) => d < maisVelho)
  const apagar = velhos.flatMap(([d, ks]) => [...ks, `resumo/${d}`]).slice(0, APAGAR_POR_LEITURA)
  await emBlocos(apagar, (k) => loja.delete(k).catch(() => {}))
  for (const [d] of velhos) porDia.delete(d)

  const anteontem = diaSP(new Date(agora.getTime() - 2 * 864e5))
  const dias = [...porDia.keys()].sort()
  const linhas: LinhaAgrupada[] = []
  for (const d of dias) if (d >= de && d <= ate) linhas.push(...(await linhasDoDia(loja, d, porDia.get(d)!, d <= anteontem)))
  return { linhas, medindoDesde: dias[0] ?? null }
}

export async function lerVisitas(req: Request, loja: () => Loja, cfg: ConfigMedidor, agora = new Date()): Promise<Response> {
  const segredo = process.env.RITMO_VISITAS_SEGREDO ?? ''
  if (!segredo) return vazio(404)
  if (req.method !== 'GET') return vazio(405)
  const q = new URL(req.url).searchParams
  const de = q.get('de')
  const ate = q.get('ate')
  if (!assinaturaValida({ segredo, timestamp: req.headers.get('x-ritmo-timestamp'), assinatura: req.headers.get('x-ritmo-assinatura'), de, ate }))
    return json(401, { erro: 'assinatura_invalida' })
  if (!periodoValido(de, ate)) return json(400, { erro: 'periodo_invalido' })
  const { linhas, medindoDesde } = await coletar(loja(), de!, ate!, agora)
  let resultados: EntradaResposta['resultados'] = []
  try {
    resultados = (await cfg.resultados?.()) ?? []
  } catch (err) {
    console.warn('[visitas] sem os resultados do negócio', err)
  }
  return json(200, montarResposta({ sistema: cfg.sistema, de: de!, ate: ate!, medindoDesde, linhas, resultados, rotulos: { acoes: cfg.acoes, resultados: cfg.rotulosResultados ?? {} }, equipe: null }))
}
