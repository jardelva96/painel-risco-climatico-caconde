import type { Indicador, MesClima } from "../api";
import {
  descreverSpi,
  mesCurto,
  mesPorExtenso,
  NIVEIS,
  numero,
  porcentagem,
} from "../calculos";

export function Situacao(p: { clima: MesClima[]; indicadores: Record<string, Indicador> }) {
  const atual = p.clima.at(-1)!;
  const nivel = NIVEIS[atual.nivel]!;
  const valor = (codigo: string) => p.indicadores[codigo]?.valor ?? 0;
  const sensiveis = valor("criancas") + valor("idosos");

  return (
    <section className="cartao situacao">
      <div className={`nivel ${nivel.classe}`}>
        <h2>Situação em {mesPorExtenso(atual.mes)}</h2>
        <p className="nivel-nome">
          <span className="selo" aria-hidden="true">
            {nivel.icone}
          </span>
          {nivel.nome}
        </p>
        <p className="explicacao">
          Seca: {NIVEIS[atual.nivel_seca ?? 0]!.nome.toLowerCase()}. Calor:{" "}
          {atual.nivel_calor === null
            ? "ainda sem dado"
            : NIVEIS[atual.nivel_calor]!.nome.toLowerCase()}
          .
        </p>
      </div>

      <dl className="numeros">
        <Numero
          nome="Chuva no mês"
          valor={`${numero(atual.chuva_mm)} mm`}
          detalhe={`o normal é ${numero(atual.chuva_normal_mm)} mm`}
        />
        <Numero
          nome="Chuva em 3 meses"
          valor={`SPI ${numero(atual.spi_3, 2)}`}
          detalhe={descreverSpi(atual.spi_3)}
        />
        <Numero
          nome="Em onda de calor"
          valor={atual.dias_onda === null ? "sem dado" : `${atual.dias_onda} dias`}
          detalhe={`máxima de ${numero(atual.tmax_absoluta, 1)} °C`}
        />
        <Numero
          nome="Crianças e idosos"
          valor={numero(sensiveis)}
          detalhe={`até 4 anos ou 60 e mais: ${porcentagem(sensiveis, valor("populacao"))} da população`}
        />
        <Numero
          nome="Casas fora da rede de água"
          valor={numero(valor("sem_rede_agua"))}
          detalhe={`${porcentagem(valor("sem_rede_agua"), valor("domicilios"))} dos domicílios`}
        />
      </dl>

      <div className="doze-meses">
        <h3>Últimos 12 meses</h3>
        <ol>
          {p.clima.slice(-12).map((mes) => {
            const n = NIVEIS[mes.nivel]!;
            return (
              <li
                key={mes.mes}
                className={n.classe}
                title={`${mesPorExtenso(mes.mes)}: ${n.nome}. SPI de 3 meses ${numero(mes.spi_3, 2)}, ${numero(mes.dias_onda)} dias em onda de calor.`}
              >
                <span className="selo" aria-hidden="true">
                  {n.icone}
                </span>
                <span className="so-leitor">{n.nome} em </span>
                {mesCurto(mes.mes)}
              </li>
            );
          })}
        </ol>
        <ul className="legenda">
          {NIVEIS.map((n) => (
            <li key={n.nome} className={n.classe}>
              <span className="selo" aria-hidden="true">
                {n.icone}
              </span>
              {n.nome}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Numero(p: { nome: string; valor: string; detalhe: string }) {
  return (
    <div>
      <dt>{p.nome}</dt>
      <dd>
        <strong>{p.valor}</strong>
        <span>{p.detalhe}</span>
      </dd>
    </div>
  );
}
