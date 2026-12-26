/** Conversa com o GeoServer pelo padrão WMS da OGC. */

export const ENDERECO_WMS = "/mapas";

export interface ItemLegenda {
  cor: string;
  texto: string;
}

interface RegraLegenda {
  title?: string;
  symbolizers: {
    Polygon?: { fill?: string };
    Raster?: { colormap?: { entries: { label: string; color: string; opacity?: string }[] } };
  }[];
}

const consulta = (parametros: Record<string, string>) =>
  `${ENDERECO_WMS}?${new URLSearchParams({ service: "WMS", version: "1.3.0", ...parametros })}`;

/** Lê a legenda do próprio estilo publicado: mudou a cor no GeoServer, muda aqui. */
export async function buscarLegenda(camada: string, estilo: string): Promise<ItemLegenda[]> {
  const resposta = await fetch(
    consulta({
      request: "GetLegendGraphic",
      layer: camada,
      style: estilo,
      format: "application/json",
    }),
  );
  if (!resposta.ok) throw new Error(`Legenda de ${camada}: ${resposta.status}`);
  const { Legend } = (await resposta.json()) as { Legend: { rules: RegraLegenda[] }[] };
  return lerRegras(Legend[0]?.rules ?? []);
}

export function lerRegras(regras: RegraLegenda[]): ItemLegenda[] {
  return regras.flatMap((regra) => {
    const simbolo = regra.symbolizers[0];
    const cores = simbolo?.Raster?.colormap?.entries;
    if (cores) {
      return cores
        .filter((entrada) => Number(entrada.opacity ?? 1) > 0)
        .map((entrada) => ({ cor: entrada.color, texto: entrada.label }));
    }
    const cor = simbolo?.Polygon?.fill;
    return cor ? [{ cor, texto: regra.title ?? "" }] : [];
  });
}

/** Meses disponíveis na camada com tempo, lidos do GetCapabilities. */
export async function buscarMeses(camada: string): Promise<string[]> {
  const resposta = await fetch(consulta({ request: "GetCapabilities" }));
  if (!resposta.ok) throw new Error(`Lista de camadas: ${resposta.status}`);
  const xml = new DOMParser().parseFromString(await resposta.text(), "text/xml");
  const alvo = [...xml.getElementsByTagName("Layer")].find(
    (no) => [...no.children].find((filho) => filho.tagName === "Name")?.textContent === camada,
  );
  const tempo = alvo?.getElementsByTagName("Dimension")[0]?.textContent ?? "";
  return tempo
    .split(",")
    .map((instante) => instante.trim().slice(0, 10))
    .filter(Boolean);
}
