import { type ReactNode, useEffect, useRef, useState } from "react";

/** Largura do elemento em pixels, para o SVG desenhar texto sempre no tamanho certo. */
export function useLargura() {
  const ref = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    const observador = new ResizeObserver(([entrada]) =>
      setLargura(Math.floor(entrada!.contentRect.width)),
    );
    observador.observe(ref.current!);
    return () => observador.disconnect();
  }, []);
  return [ref, largura] as const;
}

export interface Area {
  largura: number;
  altura: number;
  esquerda: number;
  topo: number;
  direita: number;
  base: number;
}

interface Propriedades {
  titulo: string;
  explicacao: string;
  altura?: number;
  /** Quantas posições o gráfico tem na horizontal (meses ou anos). */
  posicoes: number;
  margemDireita?: number;
  desenhar: (area: Area, x: (posicao: number) => number, ativo: number | null) => ReactNode;
  dica: (posicao: number) => ReactNode;
  tabela: { colunas: string[]; linhas: (string | number)[][] };
  legenda?: { cor: string; texto: string }[];
  children?: ReactNode;
}

export function Grafico(p: Propriedades) {
  const [ref, largura] = useLargura();
  const [ativo, setAtivo] = useState<number | null>(null);
  const altura = p.altura ?? 260;
  const area: Area = {
    largura,
    altura,
    esquerda: 44,
    topo: 12,
    // Em tela estreita o texto da direita encurta, e o gráfico ganha o espaço.
    direita: Math.max(45, largura - Math.min(p.margemDireita ?? 8, largura < 520 ? 44 : 200)),
    base: altura - 28,
  };
  const passo = (area.direita - area.esquerda) / Math.max(1, p.posicoes);
  const x = (posicao: number) => area.esquerda + passo * (posicao + 0.5);
  const limitar = (posicao: number) => Math.min(p.posicoes - 1, Math.max(0, posicao));

  return (
    <section className="cartao">
      <h3>{p.titulo}</h3>
      <p className="explicacao">{p.explicacao}</p>
      {p.legenda && (
        <ul className="legenda">
          {p.legenda.map((item) => (
            <li key={item.texto}>
              <span className="amostra" style={{ background: item.cor }} />
              {item.texto}
            </li>
          ))}
        </ul>
      )}
      <div className="grafico" ref={ref} style={{ height: altura }}>
        {largura > 0 && (
          <svg
            width={largura}
            height={altura}
            role="img"
            aria-label={`${p.titulo}. Use as setas do teclado para percorrer os valores.`}
            tabIndex={0}
            onPointerMove={(evento) => {
              const inicio = evento.currentTarget.getBoundingClientRect().left;
              const posicao = Math.floor((evento.clientX - inicio - area.esquerda) / passo);
              setAtivo(posicao >= 0 && posicao < p.posicoes ? posicao : null);
            }}
            onPointerLeave={() => setAtivo(null)}
            onBlur={() => setAtivo(null)}
            onKeyDown={(evento) => {
              const salto = { ArrowLeft: -1, ArrowRight: 1 }[evento.key];
              if (!salto) return;
              evento.preventDefault();
              setAtivo((atual) => limitar((atual ?? p.posicoes) + salto));
            }}
          >
            {p.desenhar(area, x, ativo)}
          </svg>
        )}
        {ativo !== null && ativo < p.posicoes && (
          <div
            className="dica"
            role="status"
            style={
              x(ativo) > largura / 2
                ? { right: largura - x(ativo) + 12 }
                : { left: x(ativo) + 12 }
            }
          >
            {p.dica(ativo)}
          </div>
        )}
      </div>
      {p.children}
      <details>
        <summary>Ver em tabela</summary>
        <div className="rolagem">
          <table>
            <thead>
              <tr>
                {p.tabela.colunas.map((coluna) => (
                  <th key={coluna} scope="col">
                    {coluna}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.tabela.linhas.map((linha) => (
                <tr key={linha[0]}>
                  {linha.map((celula, i) => (
                    <td key={p.tabela.colunas[i]}>{celula}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

/** Barra com a ponta arredondada e a base reta, para cima ou para baixo do zero. */
export function Barra(p: {
  x: number;
  largura: number;
  zero: number;
  y: number;
  cor: string;
  apagada?: boolean;
}) {
  const altura = Math.abs(p.zero - p.y);
  if (altura < 0.5) return null;
  const raio = Math.min(4, p.largura / 2, altura);
  const sentido = p.y < p.zero ? 1 : -1;
  const esquerda = p.x - p.largura / 2;
  const direita = p.x + p.largura / 2;
  return (
    <path
      d={`M${esquerda},${p.zero} V${p.y + sentido * raio} Q${esquerda},${p.y} ${esquerda + raio},${p.y}
          H${direita - raio} Q${direita},${p.y} ${direita},${p.y + sentido * raio} V${p.zero} Z`}
      fill={p.cor}
      opacity={p.apagada ? 0.45 : 1}
    />
  );
}

export function EixoY(p: {
  area: Area;
  marcas: number[];
  y: (valor: number) => number;
  texto: (valor: number) => string;
}) {
  return (
    <g>
      {p.marcas.map((marca) => (
        <g key={marca}>
          <line
            x1={p.area.esquerda}
            x2={p.area.direita}
            y1={p.y(marca)}
            y2={p.y(marca)}
            className={marca === 0 ? "eixo" : "grade"}
          />
          <text x={p.area.esquerda - 8} y={p.y(marca) + 4} textAnchor="end" className="marca">
            {p.texto(marca)}
          </text>
        </g>
      ))}
    </g>
  );
}

/** Anos no eixo horizontal, pulando alguns quando não cabem. */
export function EixoAnos(p: {
  area: Area;
  anos: { ano: number; posicao: number }[];
  x: (posicao: number) => number;
}) {
  const cabem = Math.max(2, Math.floor((p.area.direita - p.area.esquerda) / 48));
  const pulo = Math.ceil(p.anos.length / cabem);
  return (
    <g>
      {p.anos
        .filter((_, i) => i % pulo === 0)
        .map(({ ano, posicao }) => (
          <text
            key={ano}
            x={p.x(posicao)}
            y={p.area.base + 20}
            textAnchor="middle"
            className="marca"
          >
            {ano}
          </text>
        ))}
    </g>
  );
}
