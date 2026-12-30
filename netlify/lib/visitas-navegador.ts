/**
 * Medidor de visitas padrão do squad (lado do navegador). Igual em todos os sistemas: mudou aqui, muda em todos.
 *
 * Sem conta, sem cookie, sem terceiros: um número aleatório guardado no aparelho (troca a cada 30 dias). Os eventos
 * vão numa fila para o PRÓPRIO sistema (mesma origem) e saem juntos depois de 2 s ou quando a pessoa sai da página.
 * Se o servidor estiver fora, o evento se perde e a página segue igual: nada aqui trava nem quebra a tela.
 *
 * Não conta: quem ligou "não rastrear", e aparelho que já entrou no painel da equipe (dono, funcionário, suporte).
 */

export interface ConfigVisitas {
  /** POST do próprio sistema, ex.: "/api/visitas". */
  endpoint: string
  /** Telas da equipe: não contam, e o aparelho que passa por elas deixa de contar no site. */
  equipe?: RegExp
  /** Telas que só não contam (sem marcar o aparelho). */
  fora?: RegExp
  /** Ação que vale dinheiro pelo link clicado, além de WhatsApp, Instagram, mapa e telefone. */
  acaoDoLink?: (href: string) => string | null
  /** Ação ao abrir uma tela, ex.: a de agendar. */
  acaoDoCaminho?: (caminho: string) => string | null
}

const VISITA_NOVA_MS = 30 * 60_000
const SESSAO_MS = 30 * 864e5
const K = 'vis.'

let cfg: ConfigVisitas | null = null
let fila: { t: string; p: string }[] = []
let timer: ReturnType<typeof setTimeout> | null = null
let ultimoCaminho: string | null = null
let origem: Record<string, unknown> = {}
const memoria: Record<string, string> = {}

const ler = (k: string): string | null => {
  try {
    return localStorage.getItem(K + k) ?? memoria[k] ?? null
  } catch {
    return memoria[k] ?? null
  }
}
const gravar = (k: string, v: string) => {
  memoria[k] = v
  try {
    localStorage.setItem(K + k, v)
  } catch {
    /* aba anônima travada: vale só nesta página */
  }
}

function semRastreio(): boolean {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean }
  return n.globalPrivacyControl === true || n.doNotTrack === '1' || n.doNotTrack === 'yes'
}

const doAparelhoDaEquipe = () => Date.now() - Number(ler('equipe') ?? 0) < SESSAO_MS

function novoId(): string {
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

function sessao(): string {
  const [id, em] = (ler('sessao') ?? '').split('|')
  if (id && /^[a-f0-9]{32}$/.test(id) && Date.now() - Number(em) < SESSAO_MS) return id
  const novo = novoId()
  gravar('sessao', `${novo}|${Date.now()}`)
  gravar('ultima', '0')
  return novo
}

/** De onde veio esta entrada: utm, anúncio ou o site que mandou. */
function lerOrigem(): Record<string, unknown> {
  const o: Record<string, unknown> = {}
  try {
    const q = new URLSearchParams(location.search)
    const fonte = q.get('utm_source')
    if (fonte) {
      o.fonte = fonte.slice(0, 60)
      o.meio = q.get('utm_medium')?.slice(0, 60)
    }
    if (q.has('gclid') || q.has('anuncio')) o.anuncio = true
    if (document.referrer) {
      const host = new URL(document.referrer).hostname
      if (host && host !== location.hostname) o.referencia = host
    }
  } catch {
    /* URL estranha: segue sem origem */
  }
  return o
}

function enviar() {
  if (timer) clearTimeout(timer)
  timer = null
  if (!cfg || !fila.length) return
  const corpo = JSON.stringify({ s: sessao(), o: origem, e: fila.splice(0, 20) })
  try {
    // text/plain: o sendBeacon não manda application/json em todo navegador
    if (!navigator.sendBeacon?.(cfg.endpoint, new Blob([corpo], { type: 'text/plain' })))
      void fetch(cfg.endpoint, { method: 'POST', body: corpo, keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'text/plain' } }).catch(() => {})
  } catch {
    /* sem rede: o evento se perde, a página segue */
  }
  if (fila.length) agendar()
}

const agendar = () => {
  timer ??= setTimeout(enviar, 2000)
}

/** Caminho sem código de link nem id comprido: o segredo nunca sai do aparelho. */
function semCodigo(caminho: string): string {
  return caminho.replace(/\/(acompanhar|pagar|m|pedido|reserva|avaliar|convite|c|s|i|r)\/[^/]+.*/, '/$1/:id').replace(/\/p\/agenda\/.+/, '/p/agenda/:id').replace(/\/(?=[A-Za-z0-9_-]{20,})(?=[^/]*[A-Z])(?=[^/]*\d)[A-Za-z0-9_-]+.*|\/(?=[^/]*\d)[a-z0-9]{20,}.*/, '/:id')
}

/** Registra um evento (nome de ação do sistema). Fora das telas do cliente ou com "não rastrear": nada. */
export function registrarAcao(tipo: string) {
  try {
    if (!cfg || semRastreio() || doAparelhoDaEquipe()) return
    const p = location.pathname
    if (cfg.equipe?.test(p) || cfg.fora?.test(p)) return
    // 30 min parado (ou primeira vez) = visita nova
    sessao() // sessão nova zera a última atividade
    const agora = Date.now()
    if (agora - Number(ler('ultima') ?? 0) > VISITA_NOVA_MS) {
      origem = lerOrigem()
      gravar('origem', JSON.stringify(origem))
      fila.push({ t: 'visita', p: semCodigo(p) })
    }
    gravar('ultima', String(agora))
    fila.push({ t: tipo, p: semCodigo(p) })
    agendar()
  } catch {
    /* nunca quebra a tela */
  }
}

function mudouDeTela() {
  try {
    if (!cfg) return
    const p = location.pathname
    if (p === ultimoCaminho) return
    ultimoCaminho = p
    if (cfg.equipe?.test(p)) {
      gravar('equipe', String(Date.now()))
      fila = []
      return
    }
    registrarAcao('pagina')
    const acao = cfg.acaoDoCaminho?.(p)
    if (acao) registrarAcao(acao)
  } catch {
    /* segue sem contar */
  }
}

function aoClicar(e: Event) {
  try {
    const alvo = e.target as Element | null
    const marcado = alvo?.closest?.('[data-medir]')?.getAttribute('data-medir')
    if (marcado) return registrarAcao(marcado)
    const href = (alvo?.closest?.('a[href]') as HTMLAnchorElement | null)?.href
    if (!href) return
    const acao =
      cfg?.acaoDoLink?.(href) ??
      (/^whatsapp:|\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com|chat\.whatsapp\.com)\b/i.test(href)
        ? 'clique_whatsapp'
        : /\/\/([a-z0-9-]+\.)?(instagram\.com|instagr\.am)\b/i.test(href)
          ? 'clique_instagram'
          : /\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.|(www\.)?google\.[a-z.]+\/maps|maps\.apple\.com)/i.test(href)
            ? 'clique_mapa'
            : /^tel:/i.test(href)
              ? 'clique_telefone'
              : null)
    if (acao) registrarAcao(acao)
  } catch {
    /* nunca atrapalha o clique */
  }
}

/** Liga o medidor. Chamar uma vez, no carregamento do site. */
export function iniciarVisitas(config: ConfigVisitas) {
  if (cfg || typeof window === 'undefined') return
  cfg = config
  try {
    if (semRastreio()) return
    try {
      origem = JSON.parse(ler('origem') ?? '{}') as Record<string, unknown>
    } catch {
      origem = {}
    }
    document.addEventListener('click', aoClicar, { capture: true, passive: true })
    addEventListener('pagehide', enviar)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') enviar()
    })
    // troca de tela sem recarregar (Next, React Router): avisa depois que o endereço mudou
    const depois = () => setTimeout(mudouDeTela, 300)
    for (const metodo of ['pushState', 'replaceState'] as const) {
      const original = history[metodo].bind(history)
      history[metodo] = (...args: Parameters<History['pushState']>) => {
        original(...args)
        depois()
      }
    }
    addEventListener('popstate', depois)
    depois()
  } catch {
    /* segue sem contar */
  }
}
