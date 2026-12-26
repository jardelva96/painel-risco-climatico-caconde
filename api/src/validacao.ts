/** Erro causado por um pedido inválido. A mensagem vai para quem chamou a API. */
export class PedidoInvalido extends Error {}

const MES = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Converte AAAA-MM no primeiro dia do mês. Vazio vira nulo, que significa "sem limite". */
export function lerMes(valor: unknown, nome: string): string | null {
  if (valor === undefined || valor === "") return null;
  if (typeof valor !== "string" || !MES.test(valor)) {
    throw new PedidoInvalido(`Use ${nome} no formato ano-mês, como 2024-06.`);
  }
  return `${valor}-01`;
}

export function lerPeriodo(consulta: Record<string, unknown>): [string | null, string | null] {
  const inicio = lerMes(consulta.inicio, "inicio");
  const fim = lerMes(consulta.fim, "fim");
  if (inicio && fim && inicio > fim) {
    throw new PedidoInvalido("O início do período vem depois do fim.");
  }
  return [inicio, fim];
}

export function lerCoordenada(valor: unknown, nome: string, limite: number): number {
  const numero = typeof valor === "string" && valor.trim() !== "" ? Number(valor) : Number.NaN;
  if (!Number.isFinite(numero) || Math.abs(numero) > limite) {
    throw new PedidoInvalido(`Informe ${nome} em graus, entre -${limite} e ${limite}.`);
  }
  return numero;
}
