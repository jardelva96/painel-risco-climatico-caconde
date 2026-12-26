-- Nível de cada mês: 0 sem alerta, 1 atenção, 2 alerta, 3 alerta máximo.
CREATE VIEW nivel_mensal AS
SELECT c.*,
       CASE WHEN c.spi_3 IS NOT NULL THEN coalesce(seca.nivel, 0) END       AS nivel_seca,
       CASE WHEN c.dias_onda IS NOT NULL THEN coalesce(calor.nivel, 0) END  AS nivel_calor,
       greatest(coalesce(seca.nivel, 0), coalesce(calor.nivel, 0))          AS nivel
FROM clima_mensal c
LEFT JOIN LATERAL (
    SELECT max(l.nivel) AS nivel FROM limiar l WHERE l.perigo = 'seca' AND c.spi_3 <= l.valor
) seca ON true
LEFT JOIN LATERAL (
    SELECT max(l.nivel) AS nivel FROM limiar l WHERE l.perigo = 'calor' AND c.dias_onda >= l.valor
) calor ON true;

-- Índice de exposição de cada setor, de 0 a 1: média da posição do setor em três
-- medidas: crianças e idosos, domicílios sem rede de água e propriedades rurais por
-- 100 domicílios. Quanto mais perto de 1, mais exposto que os outros setores.
CREATE VIEW exposicao_setor AS
WITH medidas AS (
    SELECT s.*,
           round(100.0 * (criancas + idosos) / nullif(pessoas, 0), 1)             AS sensiveis_pct,
           round(100.0 * domicilios_sem_rede / nullif(domicilios_agua, 0), 1)     AS sem_rede_pct,
           round(100.0 * propriedades / nullif(domicilios_agua, 0), 1)            AS propriedades_100_dom,
           round(pessoas / nullif(area_km2, 0), 1)                                AS densidade
    FROM setor s
), completos AS (
    SELECT cod,
           percent_rank() OVER (ORDER BY sensiveis_pct)        AS p_sensiveis,
           percent_rank() OVER (ORDER BY sem_rede_pct)         AS p_sem_rede,
           percent_rank() OVER (ORDER BY propriedades_100_dom) AS p_propriedades
    FROM medidas
    WHERE sensiveis_pct IS NOT NULL AND sem_rede_pct IS NOT NULL AND propriedades_100_dom IS NOT NULL
)
SELECT m.*,
       round(((p_sensiveis + p_sem_rede + p_propriedades) / 3)::numeric, 2) AS exposicao
FROM medidas m
LEFT JOIN completos USING (cod);

-- Setor que contém um ponto clicado no mapa (longitude e latitude em WGS 84).
CREATE FUNCTION setor_no_ponto(lon double precision, lat double precision)
RETURNS SETOF exposicao_setor
LANGUAGE sql STABLE AS $$
    SELECT e.*
    FROM exposicao_setor e
    WHERE ST_Covers(e.geom, ST_Transform(ST_SetSRID(ST_MakePoint(lon, lat), 4326), 4674))
    LIMIT 1;
$$;

-- Limite de Caconde separado dos vizinhos, para virar camada própria no GeoServer.
CREATE VIEW limite_caconde AS
SELECT cod, nome, uf, area_km2, geom FROM municipio WHERE cod = '3508702';
