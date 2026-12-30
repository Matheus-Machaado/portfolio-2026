// netlify/lib/visitas.ts
import { createHmac, timingSafeEqual } from "node:crypto";
var FUSO = "America/Sao_Paulo";
var CAMINHO_RITMO = "/ritmo/visitas";
var MAX_EVENTOS_POR_LOTE = 20;
var MAX_DIAS_PERIODO = 400;
var RETENCAO_MESES = 13;
var JANELA_ASSINATURA_MS = 5 * 6e4;
function diaSP(d = /* @__PURE__ */ new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
var ROBO = /bot\b|bot\/|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|facebookcatalog|meta-externalagent|whatsapp\/|telegrambot|discordbot|skypeuripreview|embedly|quora link preview|pinterest\/|redditbot|applebot|yandex|baiduspider|duckduckbot|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|chatgpt-user|claudebot|anthropic|perplexity|ccbot|headlesschrome|phantomjs|puppeteer|playwright|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|statuscake|python-requests|python-urllib|aiohttp|curl\/|wget\/|go-http-client|okhttp|axios\/|node-fetch|undici|java\/|libwww|httpclient|postmanruntime|insomnia/i;
var ehRobo = (ua) => !ua || ua.length < 10 || ROBO.test(ua);
var dispositivoDe = (ua) => /mobi|android|iphone|ipad|ipod|windows phone|silk|kindle|opera mini|tablet/i.test(ua) ? "celular" : "computador";
var COM_CODIGO = /* @__PURE__ */ new Set(["acompanhar", "pagar", "m", "p", "pedido", "tv", "c", "reserva", "avaliar", "convite", "s", "i", "r", "proposta", "orcamento"]);
var pareceCodigo = (p) => /\d{5,}/.test(p) || /^[A-Za-z0-9_]{20,}$/.test(p) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(p) || /^[A-Za-z0-9_-]{20,}$/.test(p) && /[A-Z]/.test(p) && /\d/.test(p);
function normalizarCaminho(c) {
  let s = typeof c === "string" ? c.slice(0, 400) : "/";
  try {
    if (/^https?:\/\//i.test(s)) s = new URL(s).pathname;
  } catch {
    s = "/";
  }
  const partes = (s.split(/[?#]/)[0] ?? "/").split("/").filter(Boolean).slice(0, 6);
  const saida = [];
  for (let p of partes) {
    try {
      p = decodeURIComponent(p);
    } catch {
    }
    const anterior = saida[saida.length - 1];
    const codigo = anterior && COM_CODIGO.has(anterior) && p !== "agenda" && p !== "retorno";
    if (codigo || anterior === "agenda" && saida[0] === "p" || p.includes("@") || pareceCodigo(p)) {
      saida.push(":id");
      break;
    }
    saida.push(p.replace(/[^\p{L}\p{N}._-]/gu, "").slice(0, 60) || ":x");
  }
  return `/${saida.join("/")}`.slice(0, 200);
}
var texto = (x, max) => typeof x === "string" && x.trim() ? x.trim().slice(0, max) : null;
function limparUtm(v) {
  const t = texto(v, 60);
  if (!t || t.includes("@")) return null;
  const s = t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "_").replace(/[^a-z0-9._-]/g, "");
  return !s || /\d{8,}/.test(s) ? null : s;
}
function hostDe(v) {
  const t = texto(v, 120);
  if (!t) return null;
  try {
    const h = new URL(t.includes("://") ? t : `https://${t}`).hostname.toLowerCase().replace(/^www\./, "");
    return /^[a-z0-9.-]{1,100}$/.test(h) ? h : null;
  } catch {
    return null;
  }
}
function origemDoSite(host) {
  if (/(^|\.)instagram\.com$/.test(host) || host === "com.instagram.android") return "instagram";
  if (/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(host) || host === "com.facebook.katana") return "facebook";
  if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host) || host === "com.whatsapp") return "whatsapp";
  if (/(^|\.)tiktok\.com$/.test(host)) return "tiktok";
  if (/(^|\.)google\.[a-z.]+$/.test(host) || host === "com.google.android.googlequicksearchbox" || host === "com.google.android.gm") return "google";
  if (/(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org|search\.brave\.com)$/.test(host)) return "busca";
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return "youtube";
  return null;
}
function appDoNavegador(ua) {
  if (/instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return "facebook";
  if (/musical_ly|tiktok|bytedancewebview/i.test(ua)) return "tiktok";
  return null;
}
function classificarOrigem(o, ua, hostsProprios = []) {
  const v = o && typeof o === "object" ? o : {};
  const fonte = limparUtm(v.fonte);
  const meio = limparUtm(v.meio);
  if (v.anuncio === true || meio && /^(cpc|ppc|paid|ad|ads|anuncio|paid_social|trafego_pago|pago)$/.test(meio)) return "anuncio";
  if (fonte) {
    if (/^(ig|insta|instagram)([._-].*)?$/.test(fonte)) return "instagram";
    if (/^(fb|facebook)([._-].*)?$/.test(fonte)) return "facebook";
    if (/^(wa|zap|whatsapp)([._-].*)?$/.test(fonte)) return "whatsapp";
    if (/^google([._-].*)?$/.test(fonte)) return "google";
    return fonte.slice(0, 40);
  }
  const ref = hostDe(v.referencia);
  const proprio = ref && (ref === "localhost" || ref === "127.0.0.1" || /sslip\.io$/.test(ref) || hostsProprios.some((h) => ref === h || ref.endsWith(`.${h}`)));
  if (ref && !proprio) return origemDoSite(ref) ?? ref.slice(0, 40);
  return appDoNavegador(ua) ?? "direto";
}
function lerLote(corpo, ua, acoes, hostsProprios = [], agora = /* @__PURE__ */ new Date()) {
  if (ehRobo(ua)) return [];
  let c = corpo;
  if (typeof c === "string") {
    try {
      c = JSON.parse(c);
    } catch {
      return null;
    }
  }
  const l = c;
  if (!l || typeof l.s !== "string" || !/^[A-Za-z0-9_-]{16,64}$/.test(l.s) || !Array.isArray(l.e) || !l.e.length || l.e.length > MAX_EVENTOS_POR_LOTE) return null;
  const origem = classificarOrigem(l.o, ua, hostsProprios);
  const dispositivo = dispositivoDe(ua);
  const dia = diaSP(agora);
  const linhas = [];
  for (const e of l.e) {
    const tipo = e?.t;
    if (typeof tipo !== "string" || !(tipo === "visita" || tipo === "pagina" || acoes.includes(tipo))) continue;
    linhas.push({ dia, tipo, sessao: l.s, caminho: normalizarCaminho(e.p), origem, dispositivo });
  }
  return linhas;
}
function assinaturaValida(p) {
  const { segredo, timestamp, assinatura, de, ate } = p;
  if (!segredo || typeof timestamp !== "string" || typeof assinatura !== "string" || typeof de !== "string" || typeof ate !== "string") return false;
  if (!/^\d{10,16}$/.test(timestamp) || !/^[0-9a-fA-F]{64}$/.test(assinatura)) return false;
  if (Math.abs((p.agora ?? Date.now()) - Number(timestamp)) > JANELA_ASSINATURA_MS) return false;
  const esperada = createHmac("sha256", segredo).update(`${timestamp}.GET.${CAMINHO_RITMO}?de=${de}&ate=${ate}`).digest();
  return timingSafeEqual(esperada, Buffer.from(assinatura.toLowerCase(), "hex"));
}
var dataReal = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && (/* @__PURE__ */ new Date(`${d}T12:00:00Z`)).toISOString().slice(0, 10) === d;
function periodoValido(de, ate) {
  return dataReal(de) && dataReal(ate) && de <= ate && (Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 864e5 < MAX_DIAS_PERIODO;
}
var soma = (o, k, n) => {
  o[k] = (o[k] ?? 0) + n;
};
var maiores = (o, max) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max));
function montarResposta(e) {
  const dias = /* @__PURE__ */ new Map();
  const dia = (d) => {
    let x = dias.get(d);
    if (!x) dias.set(d, x = { visitas: 0, sessoes: /* @__PURE__ */ new Map(), origens: {}, paginas: {}, acoes: {}, resultados: {} });
    return x;
  };
  for (const l of e.linhas) {
    const d = dia(l.dia);
    d.sessoes.set(l.sessao, l.dispositivo);
    if (l.tipo === "visita") {
      d.visitas += l.n;
      soma(d.origens, l.origem, l.n);
    } else if (l.tipo === "pagina") soma(d.paginas, l.caminho, l.n);
    else soma(d.acoes, l.tipo, l.n);
  }
  for (const r of e.resultados) if (r.n > 0) soma(dia(r.dia).resultados, r.id, r.n);
  return {
    versao: 1,
    sistema: e.sistema,
    geradoEm: (e.agora ?? /* @__PURE__ */ new Date()).toISOString(),
    periodo: { de: e.de, ate: e.ate, fuso: FUSO },
    medindoDesde: e.medindoDesde,
    dias: [...dias.entries()].filter(([d]) => d >= e.de && d <= e.ate).sort(([a], [b]) => a.localeCompare(b)).map(([d, x]) => {
      const aparelhos = { celular: 0, computador: 0 };
      for (const ap of x.sessoes.values()) aparelhos[ap === "celular" ? "celular" : "computador"]++;
      return { dia: d, visitas: x.visitas, pessoas: x.sessoes.size, aparelhos, origens: x.origens, paginas: maiores(x.paginas, 30), acoes: x.acoes, resultados: x.resultados };
    }),
    rotulos: e.rotulos,
    equipe: e.equipe
  };
}

// netlify/lib/medidor-netlify.ts
var MAX_CORPO = 8 * 1024;
var LER_JUNTOS = 40;
var APAGAR_POR_LEITURA = 200;
var vazio = (status) => new Response(null, { status });
var json = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
async function receberVisitas(req, loja, cfg) {
  if (req.method !== "POST") return vazio(405);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_CORPO) return vazio(413);
  const corpo = await req.text();
  if (corpo.length > MAX_CORPO) return vazio(413);
  const linhas = lerLote(corpo, req.headers.get("user-agent") ?? "", Object.keys(cfg.acoes), cfg.hosts);
  if (!linhas) return json(400, { erro: "lote_invalido" });
  try {
    if (linhas.length) await loja().setJSON(`lote/${linhas[0].dia}/${Date.now().toString(36)}-${crypto.randomUUID()}`, linhas);
  } catch (err) {
    console.warn("[visitas] n\xE3o gravou o lote", err);
  }
  return vazio(204);
}
function agrupar(eventos) {
  const soma2 = /* @__PURE__ */ new Map();
  for (const e of eventos) {
    const chave = JSON.stringify([e.dia, e.tipo, e.sessao, e.caminho, e.origem, e.dispositivo]);
    const n = "n" in e ? e.n : 1;
    const atual = soma2.get(chave);
    if (atual) atual.n += n;
    else soma2.set(chave, { dia: e.dia, tipo: e.tipo, sessao: e.sessao, caminho: e.caminho, origem: e.origem, dispositivo: e.dispositivo, n });
  }
  return [...soma2.values()];
}
async function emBlocos(itens, f) {
  const saida = [];
  for (let i = 0; i < itens.length; i += LER_JUNTOS) saida.push(...await Promise.all(itens.slice(i, i + LER_JUNTOS).map(f)));
  return saida;
}
async function linhasDoDia(loja, dia, chaves, fechado) {
  if (fechado) {
    const resumo = await loja.get(`resumo/${dia}`, { type: "json" });
    if (resumo && resumo.lotes >= chaves.length) return resumo.linhas;
  }
  const lotes = await emBlocos(chaves, (k) => loja.get(k, { type: "json" }));
  const linhas = agrupar(lotes.flatMap((l) => Array.isArray(l) ? l : []));
  if (fechado && lotes.every(Boolean)) await loja.setJSON(`resumo/${dia}`, { lotes: chaves.length, linhas }).catch(() => {
  });
  return linhas;
}
async function coletar(loja, de, ate, agora) {
  const { blobs } = await loja.list({ prefix: "lote/" });
  const porDia = /* @__PURE__ */ new Map();
  for (const { key } of blobs) {
    const dia = key.split("/")[1];
    let lista = porDia.get(dia);
    if (!lista) porDia.set(dia, lista = []);
    lista.push(key);
  }
  const limite = new Date(agora);
  limite.setUTCMonth(limite.getUTCMonth() - RETENCAO_MESES);
  const maisVelho = diaSP(limite);
  const velhos = [...porDia].filter(([d]) => d < maisVelho);
  const apagar = velhos.flatMap(([d, ks]) => [...ks, `resumo/${d}`]).slice(0, APAGAR_POR_LEITURA);
  await emBlocos(apagar, (k) => loja.delete(k).catch(() => {
  }));
  for (const [d] of velhos) porDia.delete(d);
  const anteontem = diaSP(new Date(agora.getTime() - 2 * 864e5));
  const dias = [...porDia.keys()].sort();
  const linhas = [];
  for (const d of dias) if (d >= de && d <= ate) linhas.push(...await linhasDoDia(loja, d, porDia.get(d), d <= anteontem));
  return { linhas, medindoDesde: dias[0] ?? null };
}
async function lerVisitas(req, loja, cfg, agora = /* @__PURE__ */ new Date()) {
  const segredo = process.env.RITMO_VISITAS_SEGREDO ?? "";
  if (!segredo) return vazio(404);
  if (req.method !== "GET") return vazio(405);
  const q = new URL(req.url).searchParams;
  const de = q.get("de");
  const ate = q.get("ate");
  if (!assinaturaValida({ segredo, timestamp: req.headers.get("x-ritmo-timestamp"), assinatura: req.headers.get("x-ritmo-assinatura"), de, ate }))
    return json(401, { erro: "assinatura_invalida" });
  if (!periodoValido(de, ate)) return json(400, { erro: "periodo_invalido" });
  const { linhas, medindoDesde } = await coletar(loja(), de, ate, agora);
  let resultados = [];
  try {
    resultados = await cfg.resultados?.() ?? [];
  } catch (err) {
    console.warn("[visitas] sem os resultados do neg\xF3cio", err);
  }
  return json(200, montarResposta({ sistema: cfg.sistema, de, ate, medindoDesde, linhas, resultados, rotulos: { acoes: cfg.acoes, resultados: cfg.rotulosResultados ?? {} }, equipe: null }));
}

// netlify/lib/entrada.ts
var CONFIG = {
  sistema: "portfolio",
  hosts: ["matheus-machado-dev.com.br"],
  acoes: {
    clique_whatsapp: "Clicou no WhatsApp",
    baixou_curriculo: "Abriu o curr\xEDculo",
    clique_linkedin: "Clicou no LinkedIn",
    clique_github: "Clicou no GitHub",
    abriu_projeto: "Abriu um projeto",
    viu_case: "Chegou na se\xE7\xE3o do case",
    deu_play: "Deu play num v\xEDdeo",
    compartilhou: "Compartilhou um projeto",
    clique_instagram: "Clicou no Instagram",
    clique_mapa: "Abriu o mapa",
    clique_telefone: "Tocou no telefone"
  }
};
export {
  CONFIG,
  lerVisitas,
  receberVisitas
};
