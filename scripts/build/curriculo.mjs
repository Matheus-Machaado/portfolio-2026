// Gera assets/curriculos/curriculo.pdf e curriculo_english.pdf (texto selecionavel, bom pra robo de RH).
// Uso, com playwright instalado em algum projeto: node scripts/build/curriculo.mjs <pasta com node_modules/playwright> <pasta de saida>
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
const { chromium } = createRequire(resolve(process.argv[2], "x.js"))("playwright");
const saida = resolve(process.argv[3] ?? "assets/curriculos");

const CONTATO = (cidade, fone) => `${cidade}&nbsp; |&nbsp; ${fone}&nbsp; |&nbsp; matheus.machaado.dev@gmail.com<br>matheus-machado-dev.com.br&nbsp; |&nbsp; linkedin.com/in/matheus-machado12&nbsp; |&nbsp; github.com/Matheus-Machaado`;
const HORAS = {
  front: [14, 12, 10, 10, 8, 8, 8, 8, 8, 6, 6, 6, 6],
  py: [8, 6, 4, 4, 4, 2, 2],
  fig: [10, 10, 10, 8],
  base: [12, 8, 8, 8, 8],
};

const PT = {
  arquivo: "curriculo.pdf", lang: "pt-BR", titulo: "Currículo | Matheus Machado, Desenvolvedor Full Stack",
  cargo: "Desenvolvedor Full Stack", contato: CONTATO("São Paulo, SP", "(11) 91025-4958"),
  h: ["Resumo", "Experiência profissional", "Formação acadêmica", "Competências técnicas", "Idiomas", "Cursos complementares"],
  resumo: "Desenvolvedor full stack em tecnologia desde 2022. Desenvolvo aplicações web completas, do front-end (React, Next.js, TypeScript) ao back-end e banco de dados (Node.js, Fastify, Python, PostgreSQL), com integrações de pagamento, automações, web scraping e atendimento no WhatsApp com IA. Atuo do levantamento de requisitos à publicação e manutenção em produção.",
  exp: [
    ["Desenvolvedor Full Stack", "Independente (PJ)", "abr 2026 a atual", "Desenvolvimento de sistemas web para empresas, do levantamento de requisitos ao deploy e suporte em produção.", [
      "<b>Abdou's Barber</b> (barbearia por assinatura): sistema de gestão com agenda por profissional, planos com cobrança recorrente, loja online, comandas, caixa e financeiro; assistente de WhatsApp com IA que agenda horários, vende produtos e envia link de pagamento. Next.js, TypeScript, Fastify, Prisma, PostgreSQL.",
      "<b>Tô na Porta</b> (delivery): plataforma para cliente, loja e entregador; Pix e cartão via Mercado Pago com divisão automática de comissão; pedidos em tempo real por WebSocket e notificações push. Next.js, Fastify, Prisma, PostgreSQL.",
      "<b>Psy Trekking</b> (agência de turismo): site em 4 idiomas com roteiros e reservas, painel financeiro dos guias e captação de leads do WhatsApp; Lighthouse mobile entre 93 e 100. Next.js, Fastify, PostgreSQL.",
      "<b>Guetto Samba Show</b> (grupo musical): painel e atendente de WhatsApp que recolhe os dados do evento e monta o pedido de orçamento.",
      "Infraestrutura em VPS Linux com Docker e Coolify, deploy contínuo pelo GitHub e builds mobile no GitHub Actions.",
    ]],
    ["Desenvolvedor Full Stack Júnior", "Ridolfinvest", "dez 2024 a abr 2026", "React, JavaScript, Python, Flask, MySQL, web scraping e OCR.", [
      "Evoluí uma automação de certidões até virar a central de ferramentas usada por várias áreas, com autenticação e controle de sessão.",
      "Formulários automatizados com login, 2FA e sessão por usuário: o fluxo caiu de cerca de 15 para 5 minutos.",
      "Robôs e integrações com TRFs e TJs, com leitura de valores por OCR e gestão de cookies, tokens e sessões.",
      "Gerador de documentos com templates, extração de variáveis e histórico de versões.",
      "Varredura e recuperação de documentos que recupera mais de 300 oportunidades por semana.",
    ]],
    ["Estagiário de Desenvolvimento", "Ridolfinvest", "mar 2024 a dez 2024", "", ["Automações, raspagem de dados e integrações com Python, SQL e JavaScript; efetivado como desenvolvedor em nove meses."]],
    ["Jovem Aprendiz de TI", "Totale Tecnologia", "2022 a 2024", "", ["Manutenção de hardware, instalação e configuração de software e suporte a usuários em ambiente corporativo."]],
  ],
  form: [["MBA em Engenharia de Software", "USP/ESALQ", "nov 2025 a atual"], ["Tecnólogo em Análise e Desenvolvimento de Sistemas", "FIAP", "concluído em 2024"]],
  comp: [
    ["Linguagens", "TypeScript, JavaScript, Python, SQL, HTML, CSS"],
    ["Front-end", "React, Next.js, Astro, SolidJS, Tailwind CSS, Capacitor (Android e iOS)"],
    ["Back-end e dados", "Node.js, Fastify, Flask, Prisma, PostgreSQL, MySQL, APIs REST, WebSocket"],
    ["Infra e DevOps", "Docker, Coolify, VPS Linux, Netlify, Git, GitHub, GitHub Actions"],
    ["Integrações", "Mercado Pago, PagBank, WhatsApp, IA generativa (Gemini), Resend, OCR, web scraping"],
    ["Ferramentas", "Claude Code (agentes de IA no desenvolvimento), Figma, Power BI"],
  ],
  idiomas: "Português nativo; inglês nível conversação.",
  cursos: "<b>29 cursos certificados pela Alura, 222 horas no total</b>, de 2023 a 2026. Certificados disponíveis em <span class='n'>matheus-machado-dev.com.br</span>.",
  grupos: [
    ["Front-end", "13 cursos, 110 h", HORAS.front, ["React: desenvolvendo com JavaScript", "HTML e CSS: responsividade com mobile-first", "JavaScript para Web: crie páginas dinâmicas", "JavaScript: explorando a linguagem", "JavaScript: validando formulários", "HTML e CSS: ambientes de desenvolvimento, estrutura de arquivos e tags", "HTML e CSS: classes, posicionamento e Flexbox", "HTML e CSS: praticando HTML e CSS", "Bootstrap 5: crie uma landing page responsiva", "JavaScript: manipulando elementos no DOM", "HTML e CSS: cabeçalho, footer e variáveis CSS", "HTML e CSS: responsividade e publicação de projetos", "Bootstrap 5: novos recursos e boas práticas de HTML, CSS e JavaScript"]],
    ["Python e back-end", "7 cursos, 30 h", HORAS.py, ["Python: crie a sua primeira aplicação", "Python: aplicando a Orientação a Objetos", "Praticando Python: trabalhando com projetos", "Praticando Python: listas e tuplas", "Praticando Python: funções", "Praticando Python: laços for e while", "Praticando Python: condicionais if, elif e else"]],
    ["Design de interface", "4 cursos, 38 h", HORAS.fig, ["Figma: conhecendo a ferramenta", "Figma: conhecendo componentes da interface", "Figma: construindo o layout do seu site mobile", "Figma: componentes, auto layout e máscaras"]],
    ["Fundamentos, dados e ferramentas", "5 cursos, 44 h", HORAS.base, ["Pensamento computacional: fundamentos da computação e lógica de programação", "Git e GitHub: compartilhando e colaborando em projetos", "Power BI Desktop: construindo meu primeiro dashboard", "Excel: domine o editor de planilhas", "Funções com Excel: operações matemáticas e filtros"]],
  ],
};

const EN = {
  arquivo: "curriculo_english.pdf", lang: "en", titulo: "Resume | Matheus Machado, Full Stack Developer",
  cargo: "Full Stack Developer", contato: CONTATO("São Paulo, Brazil", "+55 11 91025-4958"),
  h: ["Summary", "Professional experience", "Education", "Technical skills", "Languages", "Additional training"],
  resumo: "Full stack developer working in technology since 2022. I build complete web applications, from the front end (React, Next.js, TypeScript) to the back end and database (Node.js, Fastify, Python, PostgreSQL), with payment integrations, automation, web scraping and AI-powered WhatsApp support. I work from requirements gathering to deployment and production maintenance.",
  exp: [
    ["Full Stack Developer", "Independent contractor", "Apr 2026 to present", "Web systems for businesses, from requirements gathering to deployment and production support.", [
      "<b>Abdou's Barber</b> (subscription barbershop): management system with per-barber scheduling, recurring subscription billing, online store, tabs, cash register and finance; AI WhatsApp assistant that books appointments, sells products and sends payment links. Next.js, TypeScript, Fastify, Prisma, PostgreSQL.",
      "<b>Tô na Porta</b> (food delivery): platform for customers, stores and couriers; Pix and card payments via Mercado Pago with automatic commission split; real-time orders over WebSocket and push notifications. Next.js, Fastify, Prisma, PostgreSQL.",
      "<b>Psy Trekking</b> (travel agency): website in 4 languages with tours and bookings, guide finance dashboard and WhatsApp lead capture; mobile Lighthouse between 93 and 100. Next.js, Fastify, PostgreSQL.",
      "<b>Guetto Samba Show</b> (live music group): dashboard and WhatsApp assistant that collects the event details and prepares the quote request.",
      "Infrastructure on a Linux VPS with Docker and Coolify, continuous deployment from GitHub and mobile builds on GitHub Actions.",
    ]],
    ["Junior Full Stack Developer", "Ridolfinvest", "Dec 2024 to Apr 2026", "React, JavaScript, Python, Flask, MySQL, web scraping and OCR.", [
      "Grew a certificate automation into the internal tools hub used by several departments, with authentication and session control.",
      "Automated forms with login, 2FA and per-user sessions: the workflow dropped from about 15 to 5 minutes.",
      "Bots and integrations with Brazilian courts, with OCR value extraction and cookie, token and session handling.",
      "Document generator with templates, variable extraction and version history.",
      "Document scanning and recovery that recovers more than 300 opportunities per week.",
    ]],
    ["Software Development Intern", "Ridolfinvest", "Mar 2024 to Dec 2024", "", ["Automation, data scraping and integrations with Python, SQL and JavaScript; hired as a developer after nine months."]],
    ["IT Apprentice", "Totale Tecnologia", "2022 to 2024", "", ["Hardware maintenance, software installation and configuration, and user support in a corporate environment."]],
  ],
  form: [["MBA in Software Engineering", "University of São Paulo (USP/ESALQ)", "Nov 2025 to present"], ["Associate degree in Systems Analysis and Development", "FIAP", "Completed 2024"]],
  comp: [
    ["Languages", "TypeScript, JavaScript, Python, SQL, HTML, CSS"],
    ["Front end", "React, Next.js, Astro, SolidJS, Tailwind CSS, Capacitor (Android and iOS)"],
    ["Back end and data", "Node.js, Fastify, Flask, Prisma, PostgreSQL, MySQL, REST APIs, WebSocket"],
    ["Infra and DevOps", "Docker, Coolify, Linux VPS, Netlify, Git, GitHub, GitHub Actions"],
    ["Integrations", "Mercado Pago, PagBank, WhatsApp, generative AI (Gemini), Resend, OCR, web scraping"],
    ["Tools", "Claude Code (AI agents for development), Figma, Power BI"],
  ],
  idiomas: "Portuguese: native; English: conversational.",
  cursos: "<b>29 certified courses from Alura, 222 hours in total</b>, from 2023 to 2026. Certificates available at <span class='n'>matheus-machado-dev.com.br</span>.",
  grupos: [
    ["Front end", "13 courses, 110 h", HORAS.front, ["React: building with JavaScript", "HTML and CSS: mobile-first responsiveness", "JavaScript for the Web: dynamic pages", "JavaScript: exploring the language", "JavaScript: form validation", "HTML and CSS: dev environment, file structure and tags", "HTML and CSS: classes, positioning and Flexbox", "HTML and CSS: practice", "Bootstrap 5: responsive landing page", "JavaScript: DOM manipulation", "HTML and CSS: header, footer and CSS variables", "HTML and CSS: responsiveness and publishing", "Bootstrap 5: new features and HTML, CSS and JS best practices"]],
    ["Python and back end", "7 courses, 30 h", HORAS.py, ["Python: your first application", "Python: object-oriented programming", "Python practice: working with projects", "Python practice: lists and tuples", "Python practice: functions", "Python practice: for and while loops", "Python practice: if, elif and else"]],
    ["Interface design", "4 courses, 38 h", HORAS.fig, ["Figma: getting to know the tool", "Figma: interface components", "Figma: building a mobile site layout", "Figma: components, auto layout and masks"]],
    ["Fundamentals, data and tools", "5 courses, 44 h", HORAS.base, ["Computational thinking: computing fundamentals and programming logic", "Git and GitHub: sharing and collaborating on projects", "Power BI Desktop: building my first dashboard", "Excel: mastering spreadsheets", "Excel functions: math operations and filters"]],
  ],
};

const CSS = `@page{size:A4;margin:12mm 14mm 10mm}*{box-sizing:border-box;margin:0;padding:0}
body{font:9.6pt/1.33 Arial,Helvetica,sans-serif;color:#000}
h1{font-size:21pt;line-height:1.15}.cargo{font-size:12.5pt;font-weight:700;margin:2pt 0 4pt}
h2{font-size:10.8pt;letter-spacing:.6pt;text-transform:uppercase;border-bottom:1.3pt solid #000;padding-bottom:2.5pt;margin:8pt 0 5pt}
.l{display:flex;justify-content:space-between;gap:10pt;margin-top:4pt}ul{padding-left:12pt}li{margin-top:.8pt}
.e{break-inside:avoid}table{border-collapse:collapse}td{vertical-align:top;padding:0 0 1.5pt}td:first-child{font-weight:700;width:104pt}
.p2{break-before:page}.p2 h2{margin-top:0}.c{display:grid;grid-template-columns:1fr 1fr;gap:0 28pt;margin-top:6pt}.g{margin-bottom:8pt}
.n{white-space:nowrap}.k{display:flex;justify-content:space-between;gap:12pt;padding-left:12pt;margin-top:1pt}.k span:last-child{white-space:nowrap}`;

const grupo = ([n, r, h, cs]) => `<div class="g"><b>${n}</b> (${r})${cs.map((c, i) => `<div class="k"><span>${c}</span><span>${h[i]} h</span></div>`).join("")}</div>`;
const pagina = (d) => `<!doctype html><html lang="${d.lang}"><head><meta charset="utf-8"><title>${d.titulo}</title><style>${CSS}</style></head><body>
<h1>Matheus Machado</h1><p class="cargo">${d.cargo}</p><p>${d.contato}</p>
<h2>${d.h[0]}</h2><p>${d.resumo}</p>
<h2>${d.h[1]}</h2>${d.exp.map(([c, e, q, s, it]) => `<div class="e"><div class="l"><span><b>${c}</b> | ${e}</span><span>${q}</span></div>${s ? `<p>${s}</p>` : ""}<ul>${it.map((x) => `<li>${x}</li>`).join("")}</ul></div>`).join("")}
<h2>${d.h[2]}</h2>${d.form.map(([c, e, q]) => `<div class="l"><span><b>${c}</b> | ${e}</span><span>${q}</span></div>`).join("")}
<h2>${d.h[3]}</h2><table>${d.comp.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}</table>
<h2>${d.h[4]}</h2><p>${d.idiomas}</p>
<section class="p2"><h2>${d.h[5]}</h2><p>${d.cursos}</p><div class="c"><div>${grupo(d.grupos[0])}</div><div>${d.grupos.slice(1).map(grupo).join("")}</div></div></section>
</body></html>`;

const b = await chromium.launch();
const p = await b.newPage();
for (const d of [PT, EN]) {
  for (const g of d.grupos) if (g[2].length !== g[3].length || g[2].reduce((a, x) => a + x, 0) !== Number(g[1].match(/(\d+) h/)[1])) throw new Error(`horas nao batem: ${g[0]}`);
  await p.setContent(pagina(d));
  const pdf = await p.pdf({ path: join(saida, d.arquivo), preferCSSPageSize: true, tagged: true });
  console.log(d.arquivo, pdf.length, "paginas", (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length);
}
await b.close();
