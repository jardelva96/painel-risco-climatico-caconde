import type { MesClima } from "./api";

export const NIVEIS = [
  { nome: "Sem alerta", icone: "✓", classe: "normal" },
  { nome: "Atenção", icone: "!", classe: "atencao" },
  { nome: "Alerta", icone: "▲", classe: "alerta" },
  { nome: "Alerta máximo", icone: "■", classe: "maximo" },
] as const;

const inteiro = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const casas = (n: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: n, maximumFractionDigits: n });
const umaCasa = casas(1);
const duasCasas = casas(2);

export const SEM_DADO = "sem dado";

export function numero(valor: number | null | undefined, decimais: 0 | 1 | 2 = 0): string {
  if (valor === null || valor === undefined) return SEM_DADO;
  return [inteiro, umaCasa, duasCasas][decimais]!.format(valor);
}

export function porcentagem(parte: number, total: number): string {
  return total > 0 ? `${inteiro.format((100 * parte) / total)}%` : SEM_DADO;
}

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** "2024-06-01" vira "junho de 2024". Sem Date, para o fuso não trocar o mês. */
export function mesPorExtenso(data: string): string {
  return `${MESES[Number(data.slice(5, 7)) - 1]} de ${data.slice(0, 4)}`;
}

export function mesCurto(data: string): string {
  return `${MESES[Number(data.slice(5, 7)) - 1]!.slice(0, 3)}/${data.slice(2, 4)}`;
}

/** Classes do SPI segundo a Organização Meteorológica Mundial. */
export function descreverSpi(spi: number | null): string {
  if (spi === null) return SEM_DADO;
  if (spi <= -2) return "seca extrema";
  if (spi <= -1.5) return "seca severa";
  if (spi <= -1) return "seca moderada";
  if (spi < 1) return "perto do normal";
  if (spi < 1.5) return "úmido";
  if (spi < 2) return "muito úmido";
  return "extremamente úmido";
}

export interface AnoCalor {
  ano: number;
  dias: number;
  /** Quantos meses do ano já têm dado. Menos de 12 quer dizer ano em andamento. */
  meses: number;
}

export function calorPorAno(clima: MesClima[]): AnoCalor[] {
  const anos = new Map<number, AnoCalor>();
  for (const mes of clima) {
    if (mes.dias_onda === null) continue;
    const ano = Number(mes.mes.slice(0, 4));
    const item = anos.get(ano) ?? { ano, dias: 0, meses: 0 };
    item.dias += mes.dias_onda;
    item.meses += 1;
    anos.set(ano, item);
  }
  return [...anos.values()].sort((a, b) => a.ano - b.ano);
}

/** O menor SPI de 12 meses de cada ano: o pior momento de seca longa. */
export function piorSecaPorAno(clima: MesClima[]): Map<number, number> {
  const anos = new Map<number, number>();
  for (const mes of clima) {
    if (mes.spi_12 === null) continue;
    const ano = Number(mes.mes.slice(0, 4));
    anos.set(ano, Math.min(anos.get(ano) ?? Infinity, mes.spi_12));
  }
  return anos;
}

/** Marcas redondas para o eixo, de zero até cobrir o máximo. */
export function marcasDoEixo(maximo: number, quantidade = 4): number[] {
  if (maximo <= 0) return [0];
  const bruto = maximo / quantidade;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p >= bruto)!;
  const marcas = [];
  for (let valor = 0; valor < maximo + passo; valor += passo) marcas.push(valor);
  return marcas;
}
