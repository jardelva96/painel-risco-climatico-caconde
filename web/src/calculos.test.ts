import { describe, expect, test } from "vitest";
import type { MesClima } from "./api";
import {
  calorPorAno,
  descreverSpi,
  marcasDoEixo,
  mesCurto,
  mesPorExtenso,
  numero,
  piorSecaPorAno,
  porcentagem,
} from "./calculos";
import { lerRegras } from "./mapas";

const mes = (data: string, extra: Partial<MesClima>) => ({ mes: data, ...extra }) as MesClima;

describe("textos", () => {
  test("datas não mudam de mês por causa do fuso", () => {
    expect(mesPorExtenso("2024-06-01")).toBe("junho de 2024");
    expect(mesCurto("2024-01-01")).toBe("jan/24");
  });
  test("número usa vírgula e avisa quando não há dado", () => {
    expect(numero(1863)).toBe("1.863");
    expect(numero(-2.57, 2)).toBe("-2,57");
    expect(numero(null)).toBe("sem dado");
    expect(numero(0)).toBe("0");
  });
  test("porcentagem não divide por zero", () => {
    expect(porcentagem(1863, 6212)).toBe("30%");
    expect(porcentagem(1, 0)).toBe("sem dado");
  });
  test.each([
    [-2, "seca extrema"],
    [-1.99, "seca severa"],
    [-1, "seca moderada"],
    [0.99, "perto do normal"],
    [1, "úmido"],
    [2, "extremamente úmido"],
  ])("SPI %d é %s", (valor, esperado) => expect(descreverSpi(valor)).toBe(esperado));
});

describe("resumo por ano", () => {
  const clima = [
    mes("2024-01-01", { dias_onda: 4, spi_12: -0.5 }),
    mes("2024-02-01", { dias_onda: 6, spi_12: -1.8 }),
    mes("2025-01-01", { dias_onda: null, spi_12: null }),
    mes("2025-02-01", { dias_onda: 3, spi_12: 0.4 }),
  ];
  test("soma os dias de onda e conta só meses com dado", () => {
    expect(calorPorAno(clima)).toEqual([
      { ano: 2024, dias: 10, meses: 2 },
      { ano: 2025, dias: 3, meses: 1 },
    ]);
  });
  test("guarda o pior SPI de cada ano", () => {
    expect([...piorSecaPorAno(clima)]).toEqual([
      [2024, -1.8],
      [2025, 0.4],
    ]);
  });
});

test.each([[193], [2100], [7], [0.8]])("eixo cobre o máximo %d com marcas redondas", (maximo) => {
  const marcas = marcasDoEixo(maximo);
  expect(marcas[0]).toBe(0);
  expect(marcas.at(-1)!).toBeGreaterThanOrEqual(maximo);
  expect(marcas.length).toBeLessThanOrEqual(6);
});

describe("legenda do GeoServer", () => {
  test("lê cor e texto de polígono", () => {
    const regras = [{ title: "até 0,2", symbolizers: [{ Polygon: { fill: "#cce3fd" } }] }];
    expect(lerRegras(regras)).toEqual([{ cor: "#cce3fd", texto: "até 0,2" }]);
  });
  test("lê a escala do raster e pula a entrada transparente", () => {
    const entries = [
      { label: "sem dado", color: "#ffffff", opacity: "0" },
      { label: "seca extrema", color: "#a81f22" },
    ];
    expect(lerRegras([{ symbolizers: [{ Raster: { colormap: { entries } } }] }])).toEqual([
      { cor: "#a81f22", texto: "seca extrema" },
    ]);
  });
});
