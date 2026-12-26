import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import { criarApp } from "../src/app.ts";
import type { Consultar } from "../src/banco.ts";

let endereco = "";
let pedidos: { sql: string; valores?: unknown[] }[] = [];
let responder: () => unknown[] = () => [];

const consultar: Consultar = async <T>(sql: string, valores?: unknown[]) => {
  pedidos.push({ sql, valores });
  return responder() as T[];
};
const servidor = criarApp(consultar).listen(0);

before(async () => {
  if (!servidor.listening) await once(servidor, "listening");
  endereco = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});
after(() => servidor.close());
beforeEach(() => {
  pedidos = [];
  responder = () => [];
});

test("clima passa o período para o banco como parâmetro", async () => {
  responder = () => [{ mes: "2024-06-01", spi_3: -2.57 }];
  const resposta = await fetch(`${endereco}/api/clima?inicio=2024-01&fim=2024-12`);
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), [{ mes: "2024-06-01", spi_3: -2.57 }]);
  assert.deepEqual(pedidos[0]!.valores, ["2024-01-01", "2024-12-01"]);
});

test("clima sem período devolve a série inteira", async () => {
  await fetch(`${endereco}/api/clima`);
  assert.deepEqual(pedidos[0]!.valores, [null, null]);
});

for (const consulta of ["inicio=2024-13", "fim=junho", "inicio=2024-06&inicio=2024-07"]) {
  test(`mês inválido (${consulta}) é recusado sem chegar ao banco`, async () => {
    const resposta = await fetch(`${endereco}/api/clima?${consulta}`);
    assert.equal(resposta.status, 400);
    assert.match(((await resposta.json()) as { erro: string }).erro, /ano-mês/);
    assert.equal(pedidos.length, 0);
  });
}

test("período invertido é recusado", async () => {
  const resposta = await fetch(`${endereco}/api/clima?inicio=2024-06&fim=2023-01`);
  assert.equal(resposta.status, 400);
});

test("CSV sai com vírgula decimal, vazio para nulo e nome de arquivo", async () => {
  responder = () => [{ mes: "2024-06-01", spi_3: -2.57, tmax_media: null }];
  const resposta = await fetch(`${endereco}/api/clima.csv`);
  assert.match(resposta.headers.get("content-disposition") ?? "", /clima-caconde\.csv/);
  const bytes = new Uint8Array(await resposta.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
  const texto = new TextDecoder().decode(bytes);
  assert.equal(texto, "mes;spi_3;tmax_media\r\n2024-06-01;-2,57;\r\n");
});

for (const consulta of ["", "lon=-46.6", "lon=&lat=", "lon=abc&lat=-21", "lon=-46&lat=-95"]) {
  test(`ponto inválido (${consulta || "vazio"}) é recusado`, async () => {
    const resposta = await fetch(`${endereco}/api/setores/ponto?${consulta}`);
    assert.equal(resposta.status, 400);
    assert.equal(pedidos.length, 0);
  });
}

test("ponto fora do município responde nulo, não erro", async () => {
  const resposta = await fetch(`${endereco}/api/setores/ponto?lon=-48&lat=-20`);
  assert.equal(resposta.status, 200);
  assert.equal(await resposta.json(), null);
});

test("falha do banco não mostra detalhe interno nem fica em cache", async (t) => {
  t.mock.method(console, "error", () => {});
  responder = () => {
    throw new Error("senha do banco incorreta");
  };
  const resposta = await fetch(`${endereco}/api/cafe`);
  assert.equal(resposta.status, 500);
  assert.equal(resposta.headers.get("cache-control"), "no-store");
  assert.doesNotMatch(await resposta.text(), /senha/);
});

test("endereço desconhecido responde 404 em JSON", async () => {
  const resposta = await fetch(`${endereco}/api/nada`);
  assert.equal(resposta.status, 404);
  assert.ok(((await resposta.json()) as { erro: string }).erro);
});
