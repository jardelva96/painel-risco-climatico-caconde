import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import {
  GeoJSON,
  MapContainer,
  Pane,
  ScaleControl,
  TileLayer,
  useMapEvents,
  WMSTileLayer,
} from "react-leaflet";
import { buscarEquipamentos, buscarSetorNoPonto, type Equipamentos, type Setor } from "../api";
import { mesPorExtenso, numero } from "../calculos";
import { buscarLegenda, buscarMeses, ENDERECO_WMS, type ItemLegenda } from "../mapas";

const LIMITES: L.LatLngBoundsExpression = [
  [-21.7, -46.79],
  [-21.41, -46.48],
];

const TEMAS = [
  {
    id: "exposicao",
    nome: "Exposição",
    camada: "exposicao_setor",
    estilo: "exposicao",
    texto: "Junta falta de rede de água, crianças e idosos e propriedades rurais. Quanto mais perto de 1, mais exposto que os outros setores.",
  },
  {
    id: "sem_rede",
    nome: "Sem rede de água",
    camada: "exposicao_setor",
    estilo: "sem_rede",
    texto: "Domicílios que usam poço, nascente ou outra fonte, mais sensíveis à seca.",
  },
  {
    id: "sensiveis",
    nome: "Crianças e idosos",
    camada: "exposicao_setor",
    estilo: "sensiveis",
    texto: "Parte da população com até 4 anos ou com 60 anos ou mais, mais sensível ao calor.",
  },
  {
    id: "propriedades",
    nome: "Propriedades rurais",
    camada: "exposicao_setor",
    estilo: "propriedades",
    texto: "Propriedades rurais para cada 100 domicílios: onde a renda depende mais da chuva.",
  },
  {
    id: "cobertura",
    nome: "Cobertura do solo",
    camada: "cobertura",
    estilo: "cobertura",
    texto: "Imagem de satélite de 2021. Parte do café aparece como árvore.",
  },
  {
    id: "spi",
    nome: "Seca mês a mês",
    camada: "spi3",
    estilo: "spi",
    texto: "SPI de 3 meses na região. Cada quadrado tem cerca de 5 km.",
  },
] as const;

type Tema = (typeof TEMAS)[number];

export function Mapa() {
  const [tema, setTema] = useState<Tema>(TEMAS[0]);
  const [legenda, setLegenda] = useState<ItemLegenda[]>([]);
  const [meses, setMeses] = useState<string[]>([]);
  const [mes, setMes] = useState(0);
  const [relevo, setRelevo] = useState(false);
  const [mostrarServicos, setMostrarServicos] = useState(false);
  const [servicos, setServicos] = useState<Equipamentos | null>(null);
  const [setor, setSetor] = useState<Setor | "fora" | "erro" | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let valido = true;
    setLegenda([]);
    buscarLegenda(tema.camada, tema.estilo)
      .then((itens) => valido && setLegenda(itens))
      .catch(() => valido && setFalhou(true));
    return () => {
      valido = false;
    };
  }, [tema]);

  useEffect(() => {
    buscarMeses("spi3")
      .then((lista) => {
        setMeses(lista);
        setMes(lista.length - 1);
      })
      .catch(() => setFalhou(true));
    buscarEquipamentos()
      .then(setServicos)
      .catch(() => setFalhou(true));
  }, []);

  const mesEscolhido = meses[mes];
  // O objeto precisa ser estável: a cada objeto novo o Leaflet recarrega as imagens.
  const parametros = useMemo(
    () => ({
      layers: tema.camada,
      styles: tema.estilo,
      format: "image/png",
      transparent: true,
      version: "1.3.0",
      ...(tema.id === "spi" && mesEscolhido ? { time: mesEscolhido } : {}),
    }),
    [tema, mesEscolhido],
  );

  return (
    <section className="cartao mapa">
      <h2>Onde o risco pesa mais</h2>
      <fieldset className="opcoes">
        <legend className="so-leitor">O que mostrar no mapa</legend>
        {TEMAS.map((opcao) => (
          <label key={opcao.id}>
            <input
              type="radio"
              name="tema"
              checked={tema.id === opcao.id}
              onChange={() => setTema(opcao)}
            />
            <span>{opcao.nome}</span>
          </label>
        ))}
      </fieldset>

      {tema.id === "spi" && meses.length > 0 && (
        <div className="tempo">
          <label htmlFor="mes">
            Mês: <strong>{mesPorExtenso(mesEscolhido!)}</strong>
          </label>
          <input
            id="mes"
            type="range"
            min={0}
            max={meses.length - 1}
            value={mes}
            aria-valuetext={mesPorExtenso(mesEscolhido!)}
            onChange={(evento) => setMes(Number(evento.target.value))}
          />
        </div>
      )}

      <div className="mapa-corpo">
        <MapContainer bounds={LIMITES} minZoom={9} maxZoom={17} scrollWheelZoom={false}>
          <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          />
          {relevo && (
            <WMSTileLayer
              url={ENDERECO_WMS}
              params={{
                layers: "relevo_sombreado",
                styles: "relevo",
                format: "image/png",
                transparent: true,
                version: "1.3.0",
              }}
              zIndex={2}
            />
          )}
          <WMSTileLayer
            url={ENDERECO_WMS}
            params={parametros}
            opacity={relevo ? 0.75 : 0.9}
            zIndex={3}
          />
          <WMSTileLayer
            url={ENDERECO_WMS}
            params={{
              layers: "municipio,limite_caconde",
              styles: "municipios,limite_caconde",
              format: "image/png",
              transparent: true,
              version: "1.3.0",
            }}
            zIndex={4}
          />
          {mostrarServicos && servicos && (
            <Pane name="servicos" style={{ zIndex: 450 }}>
              <GeoJSON
                data={servicos}
                pointToLayer={(ponto, posicao) => {
                  const { tipo, nome } = ponto.properties as { tipo: string; nome: string };
                  const saude = tipo === "saude";
                  return L.marker(posicao, {
                    title: nome,
                    icon: L.divIcon({
                      className: `servico ${tipo}`,
                      html: saude ? "+" : "E",
                      iconSize: [20, 20],
                    }),
                  }).bindTooltip(document.createTextNode(nome) as unknown as HTMLElement);
                }}
              />
            </Pane>
          )}
          <ScaleControl imperial={false} />
          <Clique
            aoClicar={(lon, lat) =>
              buscarSetorNoPonto(lon, lat)
                .then((achado) => setSetor(achado ?? "fora"))
                .catch(() => setSetor("erro"))
            }
          />
        </MapContainer>

        <aside>
          <h3>{tema.nome}</h3>
          <p className="explicacao">{tema.texto}</p>
          <ul className="legenda vertical">
            {legenda.map((item) => (
              <li key={item.texto}>
                <span className="amostra" style={{ background: item.cor }} />
                {item.texto}
              </li>
            ))}
          </ul>
          {falhou && (
            <p className="aviso">Parte do mapa não carregou. Atualize a página em instantes.</p>
          )}
          <div className="extras">
            <label>
              <input
                type="checkbox"
                checked={relevo}
                onChange={(evento) => setRelevo(evento.target.checked)}
              />
              Relevo
            </label>
            <label>
              <input
                type="checkbox"
                checked={mostrarServicos}
                onChange={(evento) => setMostrarServicos(evento.target.checked)}
              />
              Escolas (E) e saúde pública (+)
            </label>
          </div>
          <div aria-live="polite">
            <FichaDoSetor setor={setor} />
          </div>
        </aside>
      </div>
    </section>
  );
}

function Clique(p: { aoClicar: (lon: number, lat: number) => void }) {
  useMapEvents({ click: (evento) => p.aoClicar(evento.latlng.lng, evento.latlng.lat) });
  return null;
}

function FichaDoSetor({ setor }: { setor: Setor | "fora" | "erro" | null }) {
  if (setor === null) return <p className="convite">Clique no mapa para ver os dados do lugar.</p>;
  if (setor === "fora") return <p className="convite">Esse ponto fica fora de Caconde.</p>;
  if (setor === "erro") {
    return <p className="aviso">Os dados desse ponto não vieram. Clique de novo.</p>;
  }
  const linhas: [string, string][] = [
    ["Exposição", numero(setor.exposicao, 2)],
    ["Pessoas", numero(setor.pessoas)],
    ["Crianças e idosos", comPorcento(setor.sensiveis_pct)],
    ["Domicílios sem rede de água", comPorcento(setor.sem_rede_pct)],
    ["Propriedades rurais", numero(setor.propriedades)],
    ["Altitude média", `${numero(setor.altitude_m)} m`],
  ];
  return (
    <div className="ficha">
      <h4>
        Setor {setor.cod.slice(-4)} <small>
          {setor.distrito}, {setor.situacao.toLowerCase()}
        </small>
      </h4>
      <dl>
        {linhas.map(([nome, valor]) => (
          <div key={nome}>
            <dt>{nome}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const comPorcento = (valor: number | null) =>
  valor === null ? numero(null) : `${numero(valor)}%`;
