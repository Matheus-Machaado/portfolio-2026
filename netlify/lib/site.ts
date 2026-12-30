/** Liga o medidor de visitas no portfólio. Vira scripts/medidor.js (ver netlify/lib/entrada.ts). */
import { iniciarVisitas, registrarAcao } from './visitas-navegador'

;(window as unknown as { medirVisita: (tipo: string) => void }).medirVisita = registrarAcao

// fora do domínio de produção não manda nada (prévia e máquina local não contam)
if (location.hostname === 'matheus-machado-dev.com.br')
  iniciarVisitas({
    // o mesmo coletor do contador do portfólio
    endpoint: '/api/visita',
    // o painel privado: o aparelho do dono deixa de contar
    equipe: /^\/visitas(\/|$)/,
    acaoDoLink: (href) => {
      // links de compartilhar não são contato; o compartilhamento é contado pelo site.js
      if (/\/\/wa\.me\/\?|linkedin\.com\/(sharing|shareArticle)/i.test(href)) return ''
      if (/\/assets\/curriculos\//i.test(href)) return 'baixou_curriculo'
      if (/\/\/([a-z]+\.)?linkedin\.com\//i.test(href)) return 'clique_linkedin'
      if (/\/\/(www\.)?github\.com\//i.test(href)) return 'clique_github'
      return null
    },
  })
