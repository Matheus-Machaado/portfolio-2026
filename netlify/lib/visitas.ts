/**
 * Medidor de visitas padrão do squad (lado do servidor). Igual em todos os sistemas: mudou aqui, muda em todos.
 *
 * O QUE NUNCA ENTRA (LGPD): IP, nome, e-mail, telefone, o user agent inteiro (só decide na hora se é robô e se é
 * celular), o endereço completo de quem mandou (só o domínio) e códigos de link (viram ":id"). A sessão é um número
 * aleatório que o navegador troca a cada 30 dias. Quem visita sem login continua anônimo.
 *
 * A Ritmo PUXA os números (GET assinado, /ritmo/visitas?de&ate): se ela cair, nada se perde, o dado mora aqui.
 * Funções puras, sem dependência: a rota do sistema só grava e lê o banco.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

export const FUSO = 'America/Sao_Paulo'
export const CAMINHO_RITMO = '/ritmo/visitas'
export const MAX_EVENTOS_POR_LOTE = 20
export const MAX_DIAS_PERIODO = 400
export const RETENCAO_MESES = 13
const JANELA_ASSINATURA_MS = 5 * 60_000

export interface EventoVisita {
  dia: string
  tipo: string
  sessao: string
  caminho: string
  origem: string
  dispositivo: 'celular' | 'computador'
}

/** "2026-12-29" no fuso de Brasília. */
export function diaSP(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** Robôs, buscadores, prévias de link, monitores e navegador sem tela: jogados fora. */
const ROBO =
  /bot\b|bot\/|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|facebookcatalog|meta-externalagent|whatsapp\/|telegrambot|discordbot|skypeuripreview|embedly|quora link preview|pinterest\/|redditbot|applebot|yandex|baiduspider|duckduckbot|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|chatgpt-user|claudebot|anthropic|perplexity|ccbot|headlesschrome|phantomjs|puppeteer|playwright|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|statuscake|python-requests|python-urllib|aiohttp|curl\/|wget\/|go-http-client|okhttp|axios\/|node-fetch|undici|java\/|libwww|httpclient|postmanruntime|insomnia/i

export const ehRobo = (ua: string | null | undefined): boolean => !ua || ua.length < 10 || ROBO.test(ua)

const dispositivoDe = (ua: string): 'celular' | 'computador' => (/mobi|android|iphone|ipad|ipod|windows phone|silk|kindle|opera mini|tablet/i.test(ua) ? 'celular' : 'computador')

/** Primeiro pedaço do caminho cujo resto é código de link (segredo). */
const COM_CODIGO = new Set(['acompanhar', 'pagar', 'm', 'p', 'pedido', 'tv', 'c', 'reserva', 'avaliar', 'convite', 's', 'i', 'r', 'proposta', 'orcamento'])

/** Token, id ou número comprido. Endereço legível com hífen ("travessia-do-pati-5-dias") fica. */
const pareceCodigo = (p: string) =>
  /\d{5,}/.test(p) || /^[A-Za-z0-9_]{20,}$/.test(p) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(p) || (/^[A-Za-z0-9_-]{20,}$/.test(p) && /[A-Z]/.test(p) && /\d/.test(p))

/** Caminho sem query, sem âncora e sem código: "/reserva/AbC...?x=1" vira "/reserva/:id". */
export function normalizarCaminho(c: unknown): string {
  let s = typeof c === 'string' ? c.slice(0, 400) : '/'
  try {
    if (/^https?:\/\//i.test(s)) s = new URL(s).pathname
  } catch {
    s = '/'
  }
  const partes = (s.split(/[?#]/)[0] ?? '/').split('/').filter(Boolean).slice(0, 6)
  const saida: string[] = []
  for (let p of partes) {
    try {
      p = decodeURIComponent(p)
    } catch {
      /* fica como veio */
    }
    const anterior = saida[saida.length - 1]
    // "agenda" depois de /p é tela (link público da agenda), o que vem depois dela é o código
    const codigo = anterior && COM_CODIGO.has(anterior) && p !== 'agenda' && p !== 'retorno'
    if (codigo || (anterior === 'agenda' && saida[0] === 'p') || p.includes('@') || pareceCodigo(p)) {
      saida.push(':id')
      break
    }
    saida.push(p.replace(/[^\p{L}\p{N}._-]/gu, '').slice(0, 60) || ':x')
  }
  return `/${saida.join('/')}`.slice(0, 200)
}

const texto = (x: unknown, max: number) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : null)

/** utm em minúsculas, só letras, números e . _ - (e-mail ou telefone colado no link não entra). */
function limparUtm(v: unknown): string | null {
  const t = texto(v, 60)
  if (!t || t.includes('@')) return null
  const s = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_').replace(/[^a-z0-9._-]/g, '')
  return !s || /\d{8,}/.test(s) ? null : s
}

function hostDe(v: unknown): string | null {
  const t = texto(v, 120)
  if (!t) return null
  try {
    const h = new URL(t.includes('://') ? t : `https://${t}`).hostname.toLowerCase().replace(/^www\./, '')
    return /^[a-z0-9.-]{1,100}$/.test(h) ? h : null
  } catch {
    return null
  }
}

function origemDoSite(host: string): string | null {
  if (/(^|\.)instagram\.com$/.test(host) || host === 'com.instagram.android') return 'instagram'
  if (/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(host) || host === 'com.facebook.katana') return 'facebook'
  if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host) || host === 'com.whatsapp') return 'whatsapp'
  if (/(^|\.)tiktok\.com$/.test(host)) return 'tiktok'
  if (/(^|\.)google\.[a-z.]+$/.test(host) || host === 'com.google.android.googlequicksearchbox' || host === 'com.google.android.gm') return 'google'
  if (/(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org|search\.brave\.com)$/.test(host)) return 'busca'
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return 'youtube'
  return null
}

/** Navegador de dentro de um app (abriu o link no Instagram): diz de onde veio quando não tem referência. */
function appDoNavegador(ua: string): string | null {
  if (/instagram/i.test(ua)) return 'instagram'
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'facebook'
  if (/musical_ly|tiktok|bytedancewebview/i.test(ua)) return 'tiktok'
  return null
}

/** Ordem: anúncio pago, utm do link, o site que mandou, o app em que abriu e senão "direto". */
export function classificarOrigem(o: unknown, ua: string, hostsProprios: string[] = []): string {
  const v = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>
  const fonte = limparUtm(v.fonte)
  const meio = limparUtm(v.meio)
  if (v.anuncio === true || (meio && /^(cpc|ppc|paid|ad|ads|anuncio|paid_social|trafego_pago|pago)$/.test(meio))) return 'anuncio'
  if (fonte) {
    if (/^(ig|insta|instagram)([._-].*)?$/.test(fonte)) return 'instagram'
    if (/^(fb|facebook)([._-].*)?$/.test(fonte)) return 'facebook'
    if (/^(wa|zap|whatsapp)([._-].*)?$/.test(fonte)) return 'whatsapp'
    if (/^google([._-].*)?$/.test(fonte)) return 'google'
    return fonte.slice(0, 40)
  }
  const ref = hostDe(v.referencia)
  const proprio = ref && (ref === 'localhost' || ref === '127.0.0.1' || /sslip\.io$/.test(ref) || hostsProprios.some((h) => ref === h || ref.endsWith(`.${h}`)))
  if (ref && !proprio) return origemDoSite(ref) ?? ref.slice(0, 40)
  return appDoNavegador(ua) ?? 'direto'
}

/**
 * O corpo do POST (text/plain pelo sendBeacon ou já em objeto) vira as linhas a gravar. Robô: lista vazia.
 * Corpo inválido: null. `acoes` são os nomes de ação que este sistema aceita (além de visita e pagina).
 */
export function lerLote(corpo: unknown, ua: string, acoes: readonly string[], hostsProprios: string[] = [], agora = new Date()): EventoVisita[] | null {
  if (ehRobo(ua)) return []
  let c = corpo
  if (typeof c === 'string') {
    try {
      c = JSON.parse(c)
    } catch {
      return null
    }
  }
  const l = c as { s?: unknown; o?: unknown; e?: unknown } | null
  if (!l || typeof l.s !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(l.s) || !Array.isArray(l.e) || !l.e.length || l.e.length > MAX_EVENTOS_POR_LOTE) return null
  const origem = classificarOrigem(l.o, ua, hostsProprios)
  const dispositivo = dispositivoDe(ua)
  const dia = diaSP(agora)
  const linhas: EventoVisita[] = []
  for (const e of l.e as { t?: unknown; p?: unknown }[]) {
    const tipo = e?.t
    if (typeof tipo !== 'string' || !(tipo === 'visita' || tipo === 'pagina' || acoes.includes(tipo))) continue
    linhas.push({ dia, tipo, sessao: l.s, caminho: normalizarCaminho(e.p), origem, dispositivo })
  }
  return linhas
}

/** Confere a assinatura da Ritmo (HMAC do "timestamp.GET./ritmo/visitas?de=..&ate=.."), relógio até 5 min. */
export function assinaturaValida(p: { segredo: string; timestamp: unknown; assinatura: unknown; de: unknown; ate: unknown; agora?: number }): boolean {
  const { segredo, timestamp, assinatura, de, ate } = p
  if (!segredo || typeof timestamp !== 'string' || typeof assinatura !== 'string' || typeof de !== 'string' || typeof ate !== 'string') return false
  if (!/^\d{10,16}$/.test(timestamp) || !/^[0-9a-fA-F]{64}$/.test(assinatura)) return false
  if (Math.abs((p.agora ?? Date.now()) - Number(timestamp)) > JANELA_ASSINATURA_MS) return false
  const esperada = createHmac('sha256', segredo).update(`${timestamp}.GET.${CAMINHO_RITMO}?de=${de}&ate=${ate}`).digest()
  return timingSafeEqual(esperada, Buffer.from(assinatura.toLowerCase(), 'hex'))
}

const dataReal = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d

export function periodoValido(de: unknown, ate: unknown): boolean {
  return dataReal(de) && dataReal(ate) && de <= ate && (Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 864e5 < MAX_DIAS_PERIODO
}

/** Linha agrupada no banco: mesma chave de EventoVisita mais a quantidade. */
export type LinhaAgrupada = Omit<EventoVisita, 'dispositivo'> & { dispositivo: string; n: number }

export interface Pessoa {
  nome: string
  papel: string
  /** Momentos em que o sistema viu a pessoa usando (login, renovação de sessão, último acesso). */
  marcas: (Date | null | undefined)[]
}

/** Quem da equipe entrou: último acesso e em quantos dias do mês usou. Só conta de quem tem login no painel. */
export function montarEquipe(pessoas: Pessoa[], agora = new Date()) {
  const mes = diaSP(agora).slice(0, 7)
  const lista = pessoas.map((p) => {
    const marcas = p.marcas.filter((m): m is Date => m instanceof Date)
    const ultimo = marcas.length ? new Date(Math.max(...marcas.map((m) => m.getTime()))) : null
    const dias = new Set(marcas.map((m) => diaSP(m)).filter((d) => d.startsWith(mes)))
    return { nome: p.nome, papel: p.papel, ultimoAcesso: ultimo?.toISOString() ?? null, diasNoMes: dias.size }
  })
  lista.sort((a, b) => (b.ultimoAcesso ?? '').localeCompare(a.ultimoAcesso ?? '') || a.nome.localeCompare(b.nome))
  return { mes, pessoas: lista }
}

export interface EntradaResposta {
  sistema: string
  de: string
  ate: string
  /** Primeiro dia com evento gravado (null = ainda não mediu nada). */
  medindoDesde: string | null
  linhas: LinhaAgrupada[]
  /** O que o próprio banco do negócio sabe (agendamentos, pedidos, orçamentos), por dia. Nunca valor em dinheiro. */
  resultados: { dia: string; id: string; n: number }[]
  rotulos: { acoes: Record<string, string>; resultados: Record<string, string> }
  equipe: ReturnType<typeof montarEquipe> | null
  agora?: Date
}

const soma = (o: Record<string, number>, k: string, n: number) => {
  o[k] = (o[k] ?? 0) + n
}
const maiores = (o: Record<string, number>, max: number) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max))

/** O contrato que a Ritmo lê (versão 1). Vêm só os dias com algum dado. */
export function montarResposta(e: EntradaResposta) {
  type Dia = { visitas: number; sessoes: Map<string, string>; origens: Record<string, number>; paginas: Record<string, number>; acoes: Record<string, number>; resultados: Record<string, number> }
  const dias = new Map<string, Dia>()
  const dia = (d: string) => {
    let x = dias.get(d)
    if (!x) dias.set(d, (x = { visitas: 0, sessoes: new Map(), origens: {}, paginas: {}, acoes: {}, resultados: {} }))
    return x
  }
  for (const l of e.linhas) {
    const d = dia(l.dia)
    d.sessoes.set(l.sessao, l.dispositivo)
    if (l.tipo === 'visita') {
      d.visitas += l.n
      soma(d.origens, l.origem, l.n)
    } else if (l.tipo === 'pagina') soma(d.paginas, l.caminho, l.n)
    else soma(d.acoes, l.tipo, l.n)
  }
  for (const r of e.resultados) if (r.n > 0) soma(dia(r.dia).resultados, r.id, r.n)
  return {
    versao: 1 as const,
    sistema: e.sistema,
    geradoEm: (e.agora ?? new Date()).toISOString(),
    periodo: { de: e.de, ate: e.ate, fuso: FUSO },
    medindoDesde: e.medindoDesde,
    dias: [...dias.entries()]
      .filter(([d]) => d >= e.de && d <= e.ate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([d, x]) => {
        const aparelhos = { celular: 0, computador: 0 }
        for (const ap of x.sessoes.values()) aparelhos[ap === 'celular' ? 'celular' : 'computador']++
        return { dia: d, visitas: x.visitas, pessoas: x.sessoes.size, aparelhos, origens: x.origens, paginas: maiores(x.paginas, 30), acoes: x.acoes, resultados: x.resultados }
      }),
    rotulos: e.rotulos,
    equipe: e.equipe,
  }
}
export type RespostaVisitas = ReturnType<typeof montarResposta>
