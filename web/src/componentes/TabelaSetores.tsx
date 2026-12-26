import { useState } from "react";
import type { Setor } from "../api";
import { numero } from "../calculos";

const COLUNAS = [
  { chave: "exposicao", nome: "Exposição", decimais: 2 },
  { chave: "pessoas", nome: "Pessoas", decimais: 0 },
  { chave: "sensiveis_pct", nome: "Crianças e idosos (%)", decimais: 0 },
  { chave: "sem_rede_pct", nome: "Sem rede de água (%)", decimais: 0 },
  { chave: "propriedades", nome: "Propriedades rurais", decimais: 0 },
  { chave: "altitude_m", nome: "Altitude (m)", decimais: 0 },
] as const;

const RESUMIDA = 10;

export function TabelaSetores({ setores }: { setores: Setor[] }) {
  const [ordem, setOrdem] = useState<(typeof COLUNAS)[number]["chave"]>("exposicao");
  const [todos, setTodos] = useState(false);
  // Setor sem dado vai para o fim, qualquer que seja a coluna.
  const ordenados = [...setores].sort((a, b) => (b[ordem] ?? -1) - (a[ordem] ?? -1));

  return (
    <section className="cartao">
      <h2>Setores do município</h2>
      <p className="explicacao">
        Setor é a menor área usada pelo Censo. Clique no nome de uma coluna
        para ordenar do maior para o menor.
      </p>
      <div className="rolagem">
        <table className="setores">
          <thead>
            <tr>
              <th scope="col">Setor</th>
              <th scope="col">Distrito</th>
              <th scope="col">Zona</th>
              {COLUNAS.map((coluna) => (
                <th
                  key={coluna.chave}
                  scope="col"
                  aria-sort={ordem === coluna.chave ? "descending" : undefined}
                >
                  <button type="button" onClick={() => setOrdem(coluna.chave)}>
                    {coluna.nome}
                    <span aria-hidden="true">{ordem === coluna.chave ? " ↓" : ""}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(todos ? ordenados : ordenados.slice(0, RESUMIDA)).map((setor) => (
              <tr key={setor.cod}>
                <td>{setor.cod.slice(-4)}</td>
                <td>{setor.distrito}</td>
                <td>{setor.situacao}</td>
                {COLUNAS.map((coluna) => (
                  <td key={coluna.chave}>{numero(setor[coluna.chave], coluna.decimais)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="acoes">
        <button type="button" className="botao" onClick={() => setTodos(!todos)}>
          {todos ? "Mostrar só os 10 primeiros" : `Mostrar os ${setores.length} setores`}
        </button>
        <a className="botao" href="/api/setores.geojson" download="setores-caconde.geojson">
          Baixar setores (GeoJSON)
        </a>
        <a className="botao" href="/api/clima.csv">
          Baixar clima (CSV)
        </a>
      </div>
    </section>
  );
}
