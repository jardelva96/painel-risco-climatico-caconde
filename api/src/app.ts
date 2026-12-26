import express, { type ErrorRequestHandler, type Express } from "express";
import type { Consultar } from "./banco.ts";
import { paraCsv } from "./csv.ts";
import { lerCoordenada, lerPeriodo, PedidoInvalido } from "./validacao.ts";

const SQL_CLIMA = `
  SELECT * FROM nivel_mensal
  WHERE ($1::date IS NULL OR mes >= $1) AND ($2::date IS NULL OR mes <= $2)
  ORDER BY mes`;

const COLUNAS_SETOR = `
  cod, situacao, distrito, area_km2, pessoas, criancas, idosos, domicilios_agua,
  domicilios_sem_rede, propriedades, altitude_m, sensiveis_pct, sem_rede_pct,
  propriedades_100_dom, densidade, exposicao`;

/** Monta uma FeatureCollection no próprio PostGIS. O IBGE usa SIRGAS 2000; o GeoJSON, WGS 84. */
const geojson = (tabela: string, propriedades: string) => `
  SELECT json_build_object('type', 'FeatureCollection', 'features',
    coalesce(json_agg(ST_AsGeoJSON(f.*, 'geom', 6)::json), '[]'::json)) AS colecao
  FROM (SELECT ${propriedades}, ST_Transform(geom, 4326) AS geom FROM ${tabela}) f`;

export function criarApp(consultar: Consultar): Express {
  const app = express();
  app.disable("x-powered-by");

  app.get("/api/saude", async (_pedido, resposta) => {
    await consultar("SELECT 1");
    resposta.json({ situacao: "ok" });
  });

  // Os dados mudam uma vez por mês, então o navegador pode guardar por alguns minutos.
  app.use("/api", (_pedido, resposta, proximo) => {
    resposta.set("Cache-Control", "public, max-age=300");
    proximo();
  });

  app.get("/api/clima", async (pedido, resposta) => {
    resposta.json(await consultar(SQL_CLIMA, lerPeriodo(pedido.query)));
  });

  app.get("/api/clima.csv", async (pedido, resposta) => {
    const linhas = await consultar<Record<string, unknown>>(SQL_CLIMA, lerPeriodo(pedido.query));
    resposta.type("text/csv").attachment("clima-caconde.csv").send(paraCsv(linhas));
  });

  app.get("/api/limiares", async (_pedido, resposta) => {
    resposta.json(await consultar("SELECT * FROM limiar ORDER BY perigo, nivel"));
  });

  app.get("/api/indicadores", async (_pedido, resposta) => {
    resposta.json(await consultar("SELECT * FROM indicador"));
  });

  app.get("/api/cafe", async (_pedido, resposta) => {
    resposta.json(await consultar("SELECT * FROM cafe ORDER BY ano"));
  });

  app.get("/api/setores", async (_pedido, resposta) => {
    resposta.json(
      await consultar(
        `SELECT ${COLUNAS_SETOR} FROM exposicao_setor ORDER BY exposicao DESC NULLS LAST, cod`,
      ),
    );
  });

  app.get("/api/setores/ponto", async (pedido, resposta) => {
    const longitude = lerCoordenada(pedido.query.lon, "lon", 180);
    const latitude = lerCoordenada(pedido.query.lat, "lat", 90);
    const [setor] = await consultar(`SELECT ${COLUNAS_SETOR} FROM setor_no_ponto($1, $2)`, [
      longitude,
      latitude,
    ]);
    // Fora do município não é erro: a resposta é "nenhum setor".
    resposta.json(setor ?? null);
  });

  app.get("/api/setores.geojson", async (_pedido, resposta) => {
    const [linha] = await consultar<{ colecao: unknown }>(
      geojson("exposicao_setor", COLUNAS_SETOR),
    );
    resposta.type("application/geo+json").json(linha!.colecao);
  });

  app.get("/api/equipamentos.geojson", async (_pedido, resposta) => {
    const [linha] = await consultar<{ colecao: unknown }>(geojson("equipamento", "tipo, nome"));
    resposta.type("application/geo+json").json(linha!.colecao);
  });

  app.use((_pedido, resposta) => {
    resposta.status(404).json({ erro: "Este endereço não existe na API." });
  });

  const tratarErro: ErrorRequestHandler = (erro, pedido, resposta, _proximo) => {
    resposta.set("Cache-Control", "no-store");
    if (erro instanceof PedidoInvalido) {
      resposta.status(400).json({ erro: erro.message });
      return;
    }
    console.error(`${pedido.method} ${pedido.path}:`, erro);
    resposta.status(500).json({ erro: "Algo falhou do nosso lado. Tente de novo em instantes." });
  };
  app.use(tratarErro);

  return app;
}
