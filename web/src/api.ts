export interface MesClima {
  mes: string;
  chuva_mm: number;
  chuva_normal_mm: number;
  spi_1: number | null;
  spi_3: number | null;
  spi_6: number | null;
  spi_12: number | null;
  tmax_media: number | null;
  tmax_absoluta: number | null;
  dias_quentes: number | null;
  dias_onda: number | null;
  maior_sequencia: number | null;
  nivel_seca: number | null;
  nivel_calor: number | null;
  nivel: number;
}

export interface Setor {
  cod: string;
  situacao: string;
  distrito: string;
  area_km2: number;
  pessoas: number | null;
  criancas: number | null;
  idosos: number | null;
  domicilios_agua: number | null;
  domicilios_sem_rede: number | null;
  propriedades: number;
  altitude_m: number;
  sensiveis_pct: number | null;
  sem_rede_pct: number | null;
  propriedades_100_dom: number | null;
  densidade: number | null;
  exposicao: number | null;
}

export interface Indicador {
  codigo: string;
  nome: string;
  valor: number;
  unidade: string;
  ano: number;
  fonte: string;
}

export interface AnoCafe {
  ano: number;
  area_ha: number | null;
  producao_t: number | null;
  rendimento_kg_ha: number | null;
  valor_mil_reais: number | null;
}

export interface Limiar {
  perigo: "seca" | "calor";
  nivel: number;
  valor: number;
  descricao: string;
}

export type Equipamentos = GeoJSON.FeatureCollection<
  GeoJSON.Point,
  { tipo: "escola" | "saude"; nome: string }
>;

async function buscar<T>(caminho: string): Promise<T> {
  const resposta = await fetch(caminho, { signal: AbortSignal.timeout(20_000) });
  if (!resposta.ok) throw new Error(`${caminho} respondeu ${resposta.status}`);
  return resposta.json() as Promise<T>;
}

export interface Dados {
  clima: MesClima[];
  limiares: Limiar[];
  indicadores: Record<string, Indicador>;
  cafe: AnoCafe[];
  setores: Setor[];
}

export async function buscarDados(): Promise<Dados> {
  const [clima, limiares, indicadores, cafe, setores] = await Promise.all([
    buscar<MesClima[]>("/api/clima"),
    buscar<Limiar[]>("/api/limiares"),
    buscar<Indicador[]>("/api/indicadores"),
    buscar<AnoCafe[]>("/api/cafe"),
    buscar<Setor[]>("/api/setores"),
  ]);
  return {
    clima,
    limiares,
    indicadores: Object.fromEntries(indicadores.map((i) => [i.codigo, i])),
    cafe,
    setores,
  };
}

export const buscarEquipamentos = () => buscar<Equipamentos>("/api/equipamentos.geojson");

export const buscarSetorNoPonto = (lon: number, lat: number) =>
  buscar<Setor | null>(`/api/setores/ponto?lon=${lon}&lat=${lat}`);
