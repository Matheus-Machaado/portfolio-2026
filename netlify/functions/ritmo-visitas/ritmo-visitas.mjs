// GET /api/ritmo/visitas?de&ate: só a Ritmo, com assinatura (RITMO_VISITAS_SEGREDO; sem ele responde 404).
import { getStore } from "../visitas/blobs.mjs";
import { CONFIG, lerVisitas } from "../../lib/medidor.mjs";

export default (req) => lerVisitas(req, () => getStore("visitas"), CONFIG);

export const config = { path: "/api/ritmo/visitas" };
