# Painel de seca e calor de Caconde (SP)

[![Testes](https://github.com/jardelva96/painel-risco-climatico-caconde/actions/workflows/ci.yml/badge.svg)](https://github.com/jardelva96/painel-risco-climatico-caconde/actions/workflows/ci.yml)

Painel que junta dados **ambientais, sociais e econômicos** de Caconde, município de 17 mil habitantes no nordeste paulista, para acompanhar o risco de seca e de calor extremo.

> Projeto independente de estudo, feito só com dados públicos. O tema foi inspirado no Projeto Saber-Pardo (FAPESP 2025/06957-2), mas este repositório não tem vínculo com ele nem com as instituições que o conduzem.

![Mapa com a exposição de cada setor censitário, o relevo, as escolas e os postos de saúde](docs/telas/mapa.png)

O painel responde a três perguntas:

- **Como está agora?** Chuva, seca e calor do último mês, com nível de alerta e os 12 meses anteriores.
- **Onde pesa mais?** Mapa por setor censitário: falta de rede de água, crianças e idosos, propriedades rurais.
- **O que já aconteceu?** Séries desde 1991. As secas de 2014 e de 2020/2021 aparecem como as piores.

<details>
<summary>Mais telas</summary>

Seca extrema em junho de 2024, na camada com linha do tempo:

![Mapa da região em seca extrema em junho de 2024](docs/telas/seca-junho-2024.png)

Página inteira:

![Página inteira do painel](docs/telas/painel.png)

</details>

## Como os dados andam

![Fontes, processamento, PostGIS, GeoServer, API e painel](docs/arquitetura.svg)

1. `scripts/baixar-dados.sh` baixa os dados. Dos arquivos globais lê só o recorte da região, direto da internet (`/vsicurl`).
2. `etl/` (xarray, rasterio, GeoPandas) calcula os índices e grava NetCDF, GeoTIFF, GeoPackage e CSV em `dados/processados`.
3. `scripts/preparar-rasters.sh` gera o relevo sombreado e a cobertura do solo com `gdalwarp` e `gdaldem`.
4. O PostGIS guarda as tabelas, calcula o nível de cada mês e a exposição de cada setor censitário (`banco/`).
5. `scripts/publicar-geoserver.sh` publica camadas e estilos pela API REST do GeoServer.
6. `api/` (Node.js e Express) entrega JSON, GeoJSON e CSV.
7. `web/` (React e Leaflet) mostra tudo. O nginx publica só a leitura dos mapas, não a administração do GeoServer.

## Rodar

Precisa de Docker. Os dados processados já estão no repositório.

```bash
cp .env.example .env        # troque as senhas
docker compose up -d --build
bash scripts/verificar.sh   # confere a tela, a API e cada camada do mapa
```

O painel abre em `http://localhost:8085` e o GeoServer em `http://localhost:8086/geoserver`.

Para baixar os dados novos e refazer tudo desde a origem:

```bash
bash scripts/atualizar.sh
```

O arquivo traz um exemplo de agendamento mensal com `cron`.

## API

| Endereço | O que devolve |
|---|---|
| `/api/clima?inicio=2024-01&fim=2024-12` | chuva, SPI, calor e nível de cada mês |
| `/api/clima.csv` | o mesmo, para planilha |
| `/api/setores` e `/api/setores.geojson` | setores censitários com a exposição |
| `/api/setores/ponto?lon=-46.644&lat=-21.5285` | o setor que contém o ponto |
| `/api/equipamentos.geojson` | escolas e postos de saúde |
| `/api/indicadores`, `/api/cafe`, `/api/limiares` | população, economia, café e limiares |
| `/mapas` | WMS do GeoServer |

## Testes

```bash
docker compose run --rm --no-deps carga python -m pytest   # índices e processamento
cd api && npm ci && npm test
cd web && npm ci && npm test
```

A cada envio, o GitHub Actions roda esses testes, sobe a pilha inteira do zero e confere o resultado.

## Índices

- **Seca:** SPI (índice padronizado de precipitação) de 1, 3, 6 e 12 meses, com base 1991 a 2020.
- **Calor:** onda de calor = 3 dias seguidos ou mais acima do percentil 90 daquela época do ano.
- **Exposição:** média da posição de cada setor censitário em três medidas: crianças e idosos, domicílios sem rede de água e propriedades rurais. Compara os setores entre si, não mede risco absoluto.

Os limiares ficam na tabela `limiar`. Os de seca seguem as classes usuais do SPI. Os de calor são valores de demonstração e precisariam ser definidos com a equipe local.

## Fontes

| Dado | Fonte | Formato |
|---|---|---|
| Chuva mensal desde 1990 | CHIRPS v3.0, UC Santa Barbara | GeoTIFF |
| Temperatura diária | NASA POWER | NetCDF |
| Relevo | Copernicus DEM 30 m | GeoTIFF |
| Cobertura do solo | ESA WorldCover 2021 | GeoTIFF |
| Municípios e setores censitários | IBGE, 2022 | Shapefile |
| População, água, endereços, PIB e café | IBGE | CSV e API |

## Limites

- A temperatura vem de um ponto só, de um modelo com malha de cerca de 50 km. Não substitui estação meteorológica.
- O WorldCover não separa o café: parte dele aparece como árvore.
- O IBGE esconde valores muito pequenos por sigilo. Esses setores ficam sem dado, e não com zero.

## Licença

Código sob licença MIT. Cada fonte de dados tem a própria licença.
