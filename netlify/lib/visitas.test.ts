/** Medidor de visitas: o que grava, o que joga fora e como conta. Rodar: npx tsx --test src/lib/visitas.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

import { assinaturaValida, classificarOrigem, lerLote, montarEquipe, montarResposta, normalizarCaminho, periodoValido, type LinhaAgrupada } from "./visitas";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36";
const lote = { s: "a".repeat(32), o: { referencia: "l.instagram.com" }, e: [{ t: "visita", p: "/" }, { t: "pagina", p: "/reserva/AbCdEf123456789012345?x=1" }, { t: "clique_whatsapp", p: "/" }, { t: "inventado", p: "/" }] };

test("grava só o que é do sistema, sem código de link e sem dado do aparelho", () => {
  const l = lerLote(JSON.stringify(lote), IPHONE, ["clique_whatsapp"], [], new Date("2026-12-30T02:00:00Z"))!;
  assert.deepEqual(l.map((x) => x.tipo), ["visita", "pagina", "clique_whatsapp"]);
  assert.equal(l[1]!.caminho, "/reserva/:id");
  assert.equal(l[0]!.dia, "2026-12-29", "o dia é o de Brasília");
  assert.equal(l[0]!.origem, "instagram");
  assert.equal(l[0]!.dispositivo, "celular");
  assert.deepEqual(Object.keys(l[0]!).sort(), ["caminho", "dia", "dispositivo", "origem", "sessao", "tipo"]);
});

test("robô, prévia de link e navegador de teste não contam; lixo é recusado", () => {
  for (const ua of ["", "Googlebot/2.1 (+http://www.google.com/bot.html)", "WhatsApp/2.23.20 A", "facebookexternalhit/1.1", "Mozilla/5.0 HeadlessChrome/130", "curl/8.0.1 xx"])
    assert.deepEqual(lerLote(lote, ua, []), [], ua);
  assert.equal(lerLote("{oi", PC, []), null);
  assert.equal(lerLote({ s: "curta", e: [{ t: "visita" }] }, PC, []), null);
  assert.equal(lerLote({ s: "a".repeat(32), e: Array(21).fill({ t: "visita" }) }, PC, []), null);
});

test("de onde veio", () => {
  assert.equal(classificarOrigem({}, PC), "direto");
  assert.equal(classificarOrigem({ referencia: "www.google.com.br" }, PC), "google");
  assert.equal(classificarOrigem({ referencia: "wa.me" }, PC), "whatsapp");
  assert.equal(classificarOrigem({ fonte: "ig", meio: "cpc" }, PC), "anuncio");
  assert.equal(classificarOrigem({ anuncio: true, referencia: "google.com" }, PC), "anuncio");
  assert.equal(classificarOrigem({ fonte: "insta_bio" }, PC), "instagram");
  assert.equal(classificarOrigem({ fonte: "a@b.com" }, PC), "direto");
  assert.equal(classificarOrigem({}, `${IPHONE} Instagram 300.0`), "instagram");
  assert.equal(classificarOrigem({ referencia: "meusite.com" }, PC, ["meusite.com"]), "direto");
});

test("caminho: endereço legível fica, código vira :id", () => {
  assert.equal(normalizarCaminho("/roteiros/travessia-do-pati-5-dias"), "/roteiros/travessia-do-pati-5-dias");
  assert.equal(normalizarCaminho("/en/reserva/qualquercoisa"), "/en/reserva/:id");
  assert.equal(normalizarCaminho("/p/agenda/abc123"), "/p/agenda/:id");
  assert.equal(normalizarCaminho("/clientes/cm4abcdefghij1234567890"), "/clientes/:id");
  assert.equal(normalizarCaminho("/x/fulano@gmail.com"), "/x/:id");
});

test("conta visitas, pessoas, origens, páginas, aparelhos, ações e resultados por dia", () => {
  const b = { dia: "2026-12-29", caminho: "/", origem: "instagram", dispositivo: "celular" };
  const linhas: LinhaAgrupada[] = [
    { ...b, tipo: "visita", sessao: "A", n: 2 },
    { ...b, tipo: "visita", sessao: "B", origem: "google", dispositivo: "computador", n: 1 },
    { ...b, tipo: "pagina", sessao: "A", n: 3 },
    { ...b, tipo: "clique_whatsapp", sessao: "B", dispositivo: "computador", n: 1 },
  ];
  const r = montarResposta({ sistema: "x", de: "2026-12-28", ate: "2026-12-29", medindoDesde: "2026-12-29", linhas, resultados: [{ dia: "2026-12-29", id: "pedidos", n: 1 }, { dia: "2026-12-29", id: "pedidos", n: 1 }, { dia: "2026-12-01", id: "pedidos", n: 9 }], rotulos: { acoes: {}, resultados: {} }, equipe: null });
  assert.equal(r.dias.length, 1, "dia sem dado não vira zero e dia fora do período não entra");
  assert.deepEqual(r.dias[0], { dia: "2026-12-29", visitas: 3, pessoas: 2, aparelhos: { celular: 1, computador: 1 }, origens: { instagram: 2, google: 1 }, paginas: { "/": 3 }, acoes: { clique_whatsapp: 1 }, resultados: { pedidos: 2 } });
});

test("quem entrou: último acesso e dias usados no mês", () => {
  const q = montarEquipe([{ nome: "Ana", papel: "Dono", marcas: [new Date("2026-12-01T12:00:00Z"), new Date("2026-12-01T20:00:00Z"), new Date("2026-12-03T12:00:00Z"), new Date("2026-11-20T12:00:00Z"), null] }, { nome: "Bia", papel: "Recepção", marcas: [] }], new Date("2026-12-29T12:00:00Z"));
  assert.equal(q.mes, "2026-12");
  assert.deepEqual(q.pessoas[0], { nome: "Ana", papel: "Dono", ultimoAcesso: "2026-12-03T12:00:00.000Z", diasNoMes: 2 });
  assert.deepEqual(q.pessoas[1], { nome: "Bia", papel: "Recepção", ultimoAcesso: null, diasNoMes: 0 });
});

test("só a Ritmo lê: assinatura do período, com 5 minutos de folga", () => {
  const segredo = "s".repeat(32);
  const ts = String(Date.now());
  const assinatura = createHmac("sha256", segredo).update(`${ts}.GET./ritmo/visitas?de=2026-12-01&ate=2026-12-29`).digest("hex");
  const p = { segredo, timestamp: ts, assinatura, de: "2026-12-01", ate: "2026-12-29" };
  assert.equal(assinaturaValida(p), true);
  assert.equal(assinaturaValida({ ...p, ate: "2026-12-28" }), false);
  assert.equal(assinaturaValida({ ...p, segredo: "outro".repeat(8) }), false);
  assert.equal(assinaturaValida({ ...p, agora: Date.now() + 6 * 60_000 }), false);
  assert.equal(periodoValido("2026-12-29", "2026-12-01"), false);
  assert.equal(periodoValido("2026-02-30", "2026-03-01"), false);
  assert.equal(periodoValido("2026-01-01", "2026-12-29"), true);
});
