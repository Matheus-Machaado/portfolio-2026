// Origem: C:/projetos/marca-matheus/v3-noite/visitas/build.mjs (gerador ficou no PC antigo; agora editado à mão).
// Recebe um evento do portfólio e guarda como uma chave no Netlify Blobs.
// Sem IP, sem cookie, sem identificador de pessoa: só dia, evento, projeto, canal e idioma.
// A chave inteira é o dado (contar = listar chaves), então dois acessos ao mesmo tempo nunca
// se atropelam como aconteceria com um contador lido e regravado.
import { getStore } from "./blobs.mjs";
import { CONFIG, receberVisitas } from "../../lib/medidor.mjs";

const CANAIS = ["whatsapp", "linkedin", "link", "nativo"];
const ORIGENS = ["direto", "google", "busca", "linkedin", "whatsapp", "instagram", "github", "outro"];
const IDS = ["abdous-barber","to-na-porta","psy-trekking","guetto-samba-show","casa-cheia"];
// robôs e prévias de link não contam como visita (inclui o navegador de teste sem tela)
const ROBO = /bot|crawl|spider|slurp|facebookexternalhit|WhatsApp\/|HeadlessChrome|Lighthouse/i;

const vazio = (status) => new Response(null, { status });

const VIDEOS = ["doc", "com", "ep1", "ep2", "ep3", "ep4", "ep5", "ep6"];
const TRECHOS = ["10", "20", "30", "40", "50", "60", "70", "80", "90", "100"];

function valido(e, p, m) {
  if (e === "visita") return p === "-" && ORIGENS.includes(m);
  // case: chegou na seção do case | play: deu play num vídeo | assistiu: passou por um trecho de 10%
  // whatsapp: clicou pra conversar (p = parte da página de onde saiu)
  if (e === "case") return p === "-" && ORIGENS.includes(m);
  if (e === "play") return VIDEOS.includes(p) && ORIGENS.includes(m);
  if (e === "assistiu") return VIDEOS.includes(p) && TRECHOS.includes(m);
  if (e === "whatsapp") return /^[a-z0-9-]{1,24}$/.test(p) && ORIGENS.includes(m);
  if (!IDS.includes(p)) return false;
  if (e === "projeto") return m === "-";
  if (e === "compartilhou" || e === "chegou") return CANAIS.includes(m);
  return false;
}

export default async (req) => {
  if (req.method !== "POST") return vazio(405);
  if (ROBO.test(req.headers.get("user-agent") || "")) return vazio(204);
  let b;
  try {
    const txt = await req.text();
    // lote do medidor padrão do squad (lista em "e"): mesma rota, guardado à parte para a Ritmo
    if (txt.startsWith('{"s":')) return receberVisitas(new Request(req.url, { method: "POST", headers: { "user-agent": req.headers.get("user-agent") || "" }, body: txt }), () => getStore("visitas"), CONFIG);
    if (txt.length > 300) return vazio(413);
    b = JSON.parse(txt);
  } catch {
    return vazio(400);
  }
  const e = String(b.e || ""), p = String(b.p || "-"), m = String(b.m || "-"), l = b.l === "en" ? "en" : "pt";
  if (!valido(e, p, m)) return vazio(400);
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const sufixo = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  // t: 1 grava fora do ev/ (conferência depois de publicar, não entra na contagem)
  const pasta = b.t === 1 ? "teste" : "ev";
  await getStore("visitas").set(`${pasta}/${dia}/${e}/${p}/${m}/${l}/${sufixo}`, "1");
  return vazio(204);
};

export const config = { path: "/api/visita", rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ["ip", "domain"] } };
