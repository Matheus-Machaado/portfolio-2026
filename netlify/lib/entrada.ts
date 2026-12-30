/**
 * Medidor de visitas padrão do squad no portfólio: o que ele conta aqui. As funções importam o empacotado
 * netlify/lib/medidor.mjs (este repositório não tem npm install no deploy). Gerar de novo depois de mexer:
 *   npx --yes esbuild@0.25 netlify/lib/entrada.ts --bundle --platform=node --format=esm --outfile=netlify/lib/medidor.mjs
 *   npx --yes esbuild@0.25 netlify/lib/site.ts --bundle --minify --format=iife --target=es2019 --outfile=scripts/medidor.js
 * Testes: npx --yes tsx --test netlify/lib/visitas.test.ts netlify/lib/medidor-netlify.test.ts
 */
import type { ConfigMedidor } from './medidor-netlify'

export { lerVisitas, receberVisitas } from './medidor-netlify'

export const CONFIG: ConfigMedidor = {
  sistema: 'portfolio',
  hosts: ['matheus-machado-dev.com.br'],
  acoes: {
    clique_whatsapp: 'Clicou no WhatsApp',
    baixou_curriculo: 'Abriu o currículo',
    clique_linkedin: 'Clicou no LinkedIn',
    clique_github: 'Clicou no GitHub',
    abriu_projeto: 'Abriu um projeto',
    viu_case: 'Chegou na seção do case',
    deu_play: 'Deu play num vídeo',
    compartilhou: 'Compartilhou um projeto',
    clique_instagram: 'Clicou no Instagram',
    clique_mapa: 'Abriu o mapa',
    clique_telefone: 'Tocou no telefone',
  },
}
