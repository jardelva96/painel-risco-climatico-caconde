import { useCallback, useEffect, useMemo, useState } from "react";
import { buscarDados, type Dados } from "./api";
import { Economia } from "./componentes/Economia";
import { GraficoCafe, GraficoCalor, GraficoSeca, type Janela } from "./componentes/Graficos";
import { Mapa } from "./componentes/Mapa";
import { Situacao } from "./componentes/Situacao";
import { TabelaSetores } from "./componentes/TabelaSetores";

const PERIODOS = [
  { nome: "Últimos 5 anos", anos: 5 },
  { nome: "Últimos 15 anos", anos: 15 },
  { nome: "Desde 1991", anos: null },
];

const JANELAS: { valor: Janela; nome: string }[] = [
  { valor: "spi_3", nome: "3 meses (lavoura)" },
  { valor: "spi_6", nome: "6 meses" },
  { valor: "spi_12", nome: "12 meses (represa e rios)" },
];

export function App() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [falhou, setFalhou] = useState(false);

  const carregar = useCallback(() => {
    setFalhou(false);
    buscarDados()
      .then(setDados)
      .catch((erro) => {
        console.error(erro);
        setFalhou(true);
      });
  }, []);
  useEffect(carregar, [carregar]);

  return (
    <>
      <header className="topo">
        <h1>Caconde: seca e calor</h1>
        <p>Clima, população, água e economia do município no mesmo lugar.</p>
      </header>
      <main>
        {dados && dados.clima.length > 0 ? (
          <Painel dados={dados} />
        ) : falhou || dados ? (
          <section className="cartao vazio">
            <h2>Os dados não chegaram</h2>
            <p>Confira sua internet e tente de novo. Se continuar, a falha é do nosso lado.</p>
            <button type="button" className="botao" onClick={carregar}>
              Tentar de novo
            </button>
          </section>
        ) : (
          <p className="cartao vazio" role="status">
            Carregando os dados...
          </p>
        )}
      </main>
      <Rodape />
    </>
  );
}

function Painel({ dados }: { dados: Dados }) {
  const [periodo, setPeriodo] = useState(1);
  const [janela, setJanela] = useState<Janela>("spi_3");
  const clima = useMemo(() => {
    const anos = PERIODOS[periodo]!.anos;
    // 1990 só existe para completar as somas de 12 meses de 1991.
    const desde = anos ? Number(dados.clima.at(-1)!.mes.slice(0, 4)) - anos + 1 : 1991;
    return dados.clima.filter((m) => Number(m.mes.slice(0, 4)) >= desde);
  }, [dados.clima, periodo]);

  return (
    <>
      <Situacao clima={dados.clima} indicadores={dados.indicadores} />
      <Mapa />
      <div className="filtros">
        <h2>Ao longo do tempo</h2>
        <label>
          Período
          <select value={periodo} onChange={(evento) => setPeriodo(Number(evento.target.value))}>
            {PERIODOS.map((opcao, i) => (
              <option key={opcao.nome} value={i}>
                {opcao.nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          Janela da seca
          <select value={janela} onChange={(evento) => setJanela(evento.target.value as Janela)}>
            {JANELAS.map((opcao) => (
              <option key={opcao.valor} value={opcao.valor}>
                {opcao.nome}
              </option>
            ))}
          </select>
        </label>
      </div>
      <GraficoSeca clima={clima} limiares={dados.limiares} janela={janela} />
      <div className="duas-colunas">
        <GraficoCalor clima={clima} />
        <GraficoCafe
          cafe={dados.cafe.filter((a) => a.ano >= Number(clima[0]!.mes.slice(0, 4)))}
          climaCompleto={dados.clima}
        />
      </div>
      <Economia indicadores={dados.indicadores} />
      <TabelaSetores setores={dados.setores} />
    </>
  );
}

function Rodape() {
  return (
    <footer>
      <p>
        <strong>Fontes:</strong> chuva CHIRPS v3 (UC Santa Barbara), temperatura NASA POWER, relevo
        Copernicus DEM, cobertura do solo ESA WorldCover 2021, população, água, endereços, PIB e
        café do IBGE.
      </p>
      <p>
        <strong>Cuidado ao usar:</strong> a temperatura vem de um modelo com malha de cerca de 50
        km, não de uma estação em Caconde. Os níveis de calor são valores de demonstração. Este é um
        projeto de estudo e não substitui os alertas da Defesa Civil e do Cemaden.
      </p>
      <p>
        <a href="https://github.com/jardelva96/painel-risco-climatico-caconde">Código no GitHub</a>
      </p>
    </footer>
  );
}
