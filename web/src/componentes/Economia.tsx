import type { Indicador } from "../api";
import { numero, porcentagem } from "../calculos";

const SETORES = [
  { codigo: "vab_agro", cor: "var(--serie-1)" },
  { codigo: "vab_servicos", cor: "var(--serie-2)" },
  { codigo: "vab_publico", cor: "var(--serie-3)" },
  { codigo: "vab_industria", cor: "var(--serie-4)" },
];

export function Economia({ indicadores }: { indicadores: Record<string, Indicador> }) {
  const total = indicadores.vab;
  const partes = SETORES.flatMap(({ codigo, cor }) =>
    indicadores[codigo] ? [{ ...indicadores[codigo], cor }] : [],
  );
  if (!total || partes.length === 0) return null;
  const milhoes = (valor: number) => `R$ ${numero(valor / 1000)} milhões`;
  return (
    <section className="cartao">
      <h3>De onde vem a renda do município</h3>
      <p className="explicacao">
        Valor produzido por setor em {total.ano}: {milhoes(total.valor)} no total. A agropecuária é a
        parte que mais depende da chuva.
      </p>
      <div className="barra-dividida">
        {partes.map((parte) => {
          const fatia = parte.valor / total.valor;
          return (
            <div
              key={parte.codigo}
              style={{ flexGrow: parte.valor, background: parte.cor }}
              title={`${parte.nome}: ${milhoes(parte.valor)}, ${porcentagem(parte.valor, total.valor)}`}
            >
              {fatia > 0.1 && porcentagem(parte.valor, total.valor)}
            </div>
          );
        })}
      </div>
      <dl className="lista-economia">
        {partes.map((parte) => (
          <div key={parte.codigo}>
            <dt>
              <span className="amostra" style={{ background: parte.cor }} />
              {parte.nome}
            </dt>
            <dd>
              {milhoes(parte.valor)} <small>{porcentagem(parte.valor, total.valor)}</small>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
