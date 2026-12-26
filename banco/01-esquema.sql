-- Esquema do painel. Roda sozinho na primeira subida do contêiner do banco.
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE municipio (
    cod       char(7) PRIMARY KEY,
    nome      text NOT NULL,
    uf        char(2) NOT NULL,
    area_km2  numeric(10, 3) NOT NULL,
    geom      geometry(MultiPolygon, 4674) NOT NULL
);
CREATE INDEX municipio_geom_idx ON municipio USING gist (geom);

CREATE TABLE setor (
    cod                  char(15) PRIMARY KEY,
    situacao             text NOT NULL,
    distrito             text NOT NULL,
    area_km2             numeric(12, 6) NOT NULL,
    pessoas              integer,
    criancas             integer,
    idosos               integer,
    domicilios_agua      integer,
    domicilios_sem_rede  integer,
    propriedades         integer NOT NULL,
    altitude_m           integer,
    geom                 geometry(MultiPolygon, 4674) NOT NULL
);
COMMENT ON COLUMN setor.propriedades IS 'Estabelecimentos agropecuários no cadastro de endereços do Censo 2022.';
COMMENT ON COLUMN setor.criancas IS '0 a 4 anos. Nulo quando o IBGE protege o dado por sigilo.';
COMMENT ON COLUMN setor.idosos IS '60 anos ou mais. Nulo quando o IBGE protege o dado por sigilo.';
CREATE INDEX setor_geom_idx ON setor USING gist (geom);

CREATE TABLE equipamento (
    id    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo  text NOT NULL CHECK (tipo IN ('escola', 'saude')),
    nome  text NOT NULL,
    geom  geometry(Point, 4674) NOT NULL
);

CREATE TABLE clima_mensal (
    mes              date PRIMARY KEY CHECK (extract(day FROM mes) = 1),
    chuva_mm         numeric(7, 1) NOT NULL,
    chuva_normal_mm  numeric(7, 1) NOT NULL,
    spi_1            numeric(5, 2),
    spi_3            numeric(5, 2),
    spi_6            numeric(5, 2),
    spi_12           numeric(5, 2),
    tmax_media       numeric(4, 1),
    tmax_absoluta    numeric(4, 1),
    dias_quentes     smallint,
    dias_onda        smallint,
    maior_sequencia  smallint
);

CREATE TABLE indicador (
    codigo   text PRIMARY KEY,
    nome     text NOT NULL,
    valor    numeric NOT NULL,
    unidade  text NOT NULL,
    ano      smallint NOT NULL,
    fonte    text NOT NULL
);

CREATE TABLE cafe (
    ano               smallint PRIMARY KEY,
    area_ha           integer,
    producao_t        integer,
    rendimento_kg_ha  integer,
    valor_mil_reais   integer
);

-- Limiares ficam em tabela para a equipe local poder ajustar sem mexer no código.
CREATE TABLE limiar (
    perigo     text NOT NULL CHECK (perigo IN ('seca', 'calor')),
    nivel      smallint NOT NULL CHECK (nivel BETWEEN 1 AND 3),
    valor      numeric NOT NULL,
    descricao  text NOT NULL,
    PRIMARY KEY (perigo, nivel)
);

INSERT INTO limiar (perigo, nivel, valor, descricao) VALUES
    ('seca', 1, -1.0, 'SPI-3 de -1,0 ou menos: seca moderada'),
    ('seca', 2, -1.5, 'SPI-3 de -1,5 ou menos: seca severa'),
    ('seca', 3, -2.0, 'SPI-3 de -2,0 ou menos: seca extrema'),
    ('calor', 1, 3, '3 dias ou mais em onda de calor no mês'),
    ('calor', 2, 6, '6 dias ou mais em onda de calor no mês'),
    ('calor', 3, 10, '10 dias ou mais em onda de calor no mês');
