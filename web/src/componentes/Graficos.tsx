import type { AnoCafe, Limiar, MesClima } from "../api";
import {
  calorPorAno,
  descreverSpi,
  marcasDoEixo,
  mesPorExtenso,
  numero,
  piorSecaPorAno,
} from "../calculos";
import { Barra, EixoAnos, EixoY, Grafico } from "./Grafico";

export type Janela = "spi_3" | "spi_6" | "spi_12";

const LARGURA_MAXIMA_BARRA = 24;

export function GraficoSeca(p: { clima: MesClima[]; limiares: Limiar[]; janela: Janela }) {
  const meses = p.clima.filter((m) => m[p.janela] !== null);
  const quantos = p.janela.slice(4);
  const linhas = p.limiares.filter((l) => l.perigo === "seca");
  // Os limiares do painel valem para o SPI de 3 meses.
  const mostrarLimiares = p.janela === "spi_3";
  return (
    <Grafico
      titulo={`Seca: SPI de ${quantos} meses`}
      explicacao={`Compara a chuva dos últimos ${quantos} meses com a mesma época de 1991 a 2020. Zero é o normal. Abaixo de zero choveu menos.`}
      altura={300}
      posicoes={meses.length}
      margemDireita={mostrarLimiares ? 112 : 8}
      legenda={[
        { cor: "var(--seco)", texto: "choveu menos que o normal" },
        { cor: "var(--umido)", texto: "choveu mais que o normal" },
      ]}
      desenhar={(area, x, ativo) => {
        const y = (v: number) => area.topo + ((3 - v) / 6) * (area.base - area.topo);
        const passo = (area.direita - area.esquerda) / meses.length;
        const anos = meses.flatMap((m, posicao) =>
          m.mes.endsWith("-01-01") ? [{ ano: Number(m.mes.slice(0, 4)), posicao }] : [],
        );
        return (
          <>
            <EixoY area={area} marcas={[-3, -2, -1, 0, 1, 2, 3]} y={y} texto={(v) => numero(v)} />
            {meses.map((m, i) => (
              <Barra
                key={m.mes}
                x={x(i)}
                largura={Math.min(LARGURA_MAXIMA_BARRA, passo > 5 ? passo - 2 : passo)}
                zero={y(0)}
                y={y(m[p.janela]!)}
                cor={m[p.janela]! < 0 ? "var(--seco)" : "var(--umido)"}
                apagada={ativo !== null && ativo !== i}
              />
            ))}
            {mostrarLimiares &&
              linhas.map((l) => (
                <g key={l.nivel}>
                  <line
                    x1={area.esquerda}
                    x2={area.direita}
                    y1={y(l.valor)}
                    y2={y(l.valor)}
                    className="limiar"
                  />
                  <text x={area.direita + 6} y={y(l.valor) + 4} className="marca">
                    {area.largura < 520 ? "" : `${["", "atenção", "alerta", "máximo"][l.nivel]} `}
                    {numero(l.valor, 1)}
                  </text>
                </g>
              ))}
            <EixoAnos area={area} anos={anos} x={x} />
          </>
        );
      }}
      dica={(i) => {
        const m = meses[i]!;
        return (
          <>
            <strong>{mesPorExtenso(m.mes)}</strong>
            <span>
              SPI {numero(m[p.janela], 2)}: {descreverSpi(m[p.janela])}
            </span>
            <span>
              Chuva no mês: {numero(m.chuva_mm)} mm (normal {numero(m.chuva_normal_mm)} mm)
            </span>
          </>
        );
      }}
      tabela={{
        colunas: ["Mês", "SPI", "Classe", "Chuva (mm)", "Normal (mm)"],
        linhas: [...meses]
          .reverse()
          .map((m) => [
            mesPorExtenso(m.mes),
            numero(m[p.janela], 2),
            descreverSpi(m[p.janela]),
            numero(m.chuva_mm),
            numero(m.chuva_normal_mm),
          ]),
      }}
    />
  );
}

export function GraficoCalor(p: { clima: MesClima[] }) {
  const anos = calorPorAno(p.clima);
  const marcas = marcasDoEixo(Math.max(1, ...anos.map((a) => a.dias)));
  const maior = anos.reduce((a, b) => (b.dias > a.dias ? b : a), anos[0]!);
  return (
    <Grafico
      titulo="Calor: dias em onda de calor por ano"
      explicacao="Conta os dias dentro de sequências de 3 ou mais dias mais quentes que 90% dos dias da mesma época, de 1991 a 2020."
      posicoes={anos.length}
      desenhar={(area, x, ativo) => {
        const y = (v: number) =>
          area.base - (v / marcas.at(-1)!) * (area.base - area.topo);
        const passo = (area.direita - area.esquerda) / anos.length;
        return (
          <>
            <EixoY area={area} marcas={marcas} y={y} texto={(v) => numero(v)} />
            {anos.map((a, i) => (
              <Barra
                key={a.ano}
                x={x(i)}
                largura={Math.min(LARGURA_MAXIMA_BARRA, passo - 2)}
                zero={y(0)}
                y={y(a.dias)}
                cor="var(--calor)"
                apagada={ativo !== null && ativo !== i}
              />
            ))}
            {ativo === null && (
              <text
                x={x(anos.indexOf(maior))}
                y={y(maior.dias) - 5}
                textAnchor="middle"
                className="valor"
              >
                {maior.dias}
              </text>
            )}
            <EixoAnos area={area} anos={anos.map((a, i) => ({ ano: a.ano, posicao: i }))} x={x} />
          </>
        );
      }}
      dica={(i) => (
        <>
          <strong>{anos[i]!.ano}</strong>
          <span>{anos[i]!.dias} dias em onda de calor</span>
          {anos[i]!.meses < 12 && <span>Conta só {anos[i]!.meses} meses do ano</span>}
        </>
      )}
      tabela={{
        colunas: ["Ano", "Dias em onda de calor", "Meses com dado"],
        linhas: [...anos].reverse().map((a) => [a.ano, a.dias, a.meses]),
      }}
    />
  );
}

export function GraficoCafe(p: { cafe: AnoCafe[]; climaCompleto: MesClima[] }) {
  const anos = p.cafe.filter((a) => a.rendimento_kg_ha !== null);
  const seca = piorSecaPorAno(p.climaCompleto);
  const marcas = marcasDoEixo(Math.max(1, ...anos.map((a) => a.rendimento_kg_ha!)));
  const ultimo = anos.at(-1)!;
  return (
    <Grafico
      titulo="Café: rendimento por ano"
      explicacao="Quilos de café por hectare colhido. A planta alterna ano bom e ano fraco, e geada e preço também pesam: queda aqui não prova efeito da seca."
      posicoes={anos.length}
      margemDireita={52}
      desenhar={(area, x, ativo) => {
        const y = (v: number) =>
          area.base - (v / marcas.at(-1)!) * (area.base - area.topo);
        const pontos = anos.map((a, i) => `${x(i)},${y(a.rendimento_kg_ha!)}`).join(" ");
        const marcado = ativo ?? anos.length - 1;
        return (
          <>
            <EixoY area={area} marcas={marcas} y={y} texto={(v) => numero(v)} />
            {ativo !== null && (
              <line
                x1={x(ativo)}
                x2={x(ativo)}
                y1={area.topo}
                y2={area.base}
                className="mira"
              />
            )}
            <polyline points={pontos} className="linha" />
            <circle
              cx={x(marcado)}
              cy={y(anos[marcado]!.rendimento_kg_ha!)}
              r={5}
              className="ponto"
            />
            {ativo === null && (
              <text
                x={x(anos.length - 1) + 10}
                y={y(ultimo.rendimento_kg_ha!) + 4}
                className="valor"
              >
                {numero(ultimo.rendimento_kg_ha)}
              </text>
            )}
            <EixoAnos area={area} anos={anos.map((a, i) => ({ ano: a.ano, posicao: i }))} x={x} />
          </>
        );
      }}
      dica={(i) => {
        const a = anos[i]!;
        return (
          <>
            <strong>{a.ano}</strong>
            <span>{numero(a.rendimento_kg_ha)} kg por hectare</span>
            <span>{numero(a.producao_t)} toneladas</span>
            <span>Pior SPI de 12 meses no ano: {numero(seca.get(a.ano), 2)}</span>
          </>
        );
      }}
      tabela={{
        colunas: ["Ano", "kg por hectare", "Toneladas", "Hectares", "Pior SPI-12"],
        linhas: [...anos]
          .reverse()
          .map((a) => [
            a.ano,
            numero(a.rendimento_kg_ha),
            numero(a.producao_t),
            numero(a.area_ha),
            numero(seca.get(a.ano), 2),
          ]),
      }}
    />
  );
}
