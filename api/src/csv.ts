type Linha = Record<string, unknown>;

/** Gera CSV com ponto e vírgula e vírgula decimal, como o Excel em português espera. */
export function paraCsv(linhas: Linha[]): string {
  if (linhas.length === 0) return "";
  const colunas = Object.keys(linhas[0]!);
  const corpo = linhas.map((linha) => colunas.map((coluna) => campo(linha[coluna])).join(";"));
  // A marca no começo faz o Excel reconhecer os acentos.
  return "\uFEFF" + [colunas.join(";"), ...corpo].join("\r\n") + "\r\n";
}

function campo(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number") return String(valor).replace(".", ",");
  const texto = String(valor);
  return /[";\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}
