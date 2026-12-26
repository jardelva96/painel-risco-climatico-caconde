import pg from "pg";

// O driver devolve numeric e date como texto. Aqui os valores são pequenos, então viram
// número, e a data fica no formato AAAA-MM-DD, sem fuso.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);
pg.types.setTypeParser(pg.types.builtins.DATE, (texto) => texto);

export type Consultar = <T>(sql: string, valores?: unknown[]) => Promise<T[]>;

export function conectar(url: string): { consultar: Consultar; encerrar: () => Promise<void> } {
  const conexoes = new pg.Pool({
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
  });
  // Sem isto, uma queda do banco com conexão parada derruba o processo.
  conexoes.on("error", (erro) => console.error("Conexão com o banco caiu:", erro.message));
  return {
    consultar: async (sql, valores) => (await conexoes.query(sql, valores)).rows,
    encerrar: () => conexoes.end(),
  };
}
