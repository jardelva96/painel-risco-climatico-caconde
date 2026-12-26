"""Grava os arquivos processados no PostGIS. Pode rodar de novo: troca os dados antigos."""

import os

import geopandas as gpd
import pandas as pd
import psycopg
from psycopg import sql
from shapely.geometry import MultiPolygon

from . import config


def carregar_tudo() -> None:
    clima = pd.read_csv(config.PROCESSADOS / "clima_mensal.csv")
    indicadores = pd.read_csv(config.PROCESSADOS / "indicadores.csv")
    cafe = pd.read_csv(config.PROCESSADOS / "cafe.csv")
    municipios = _ler_mapa("municipios")
    setores = _ler_mapa("setores")
    equipamentos = _ler_mapa("equipamentos")

    # Uma transação só: se algo falhar, o painel continua com os dados anteriores.
    with psycopg.connect(os.environ["DATABASE_URL"]) as conexao, conexao.cursor() as cursor:
        for nome, tabela in [
            ("municipio", municipios),
            ("setor", setores),
            ("equipamento", equipamentos),
            ("clima_mensal", clima),
            ("indicador", indicadores),
            ("cafe", cafe),
        ]:
            _trocar(cursor, nome, tabela)
            print(f"{nome}: {len(tabela)} linhas")


def _ler_mapa(nome: str) -> pd.DataFrame:
    mapa = gpd.read_file(config.PROCESSADOS / f"{nome}.gpkg")
    # As tabelas de área guardam só multipolígonos.
    multi = mapa.geometry.map(lambda g: MultiPolygon([g]) if g.geom_type == "Polygon" else g)
    tabela = pd.DataFrame(mapa.drop(columns="geometry"))
    tabela["geom"] = [f"SRID={config.EPSG_GEOGRAFICO};{g.wkt}" for g in multi]
    return tabela


def _trocar(cursor: psycopg.Cursor, nome: str, tabela: pd.DataFrame) -> None:
    cursor.execute(sql.SQL("DELETE FROM {}").format(sql.Identifier(nome)))
    comando = sql.SQL("COPY {} ({}) FROM STDIN").format(
        sql.Identifier(nome), sql.SQL(", ").join(map(sql.Identifier, tabela.columns))
    )
    with cursor.copy(comando) as copia:
        for linha in tabela.itertuples(index=False):
            copia.write_row([_valor(v) for v in linha])


def _valor(valor):
    """Vazio vira nulo, e 12.0 vira 12 para caber em coluna inteira."""
    if pd.isna(valor):
        return None
    if isinstance(valor, float) and valor.is_integer():
        return int(valor)
    return valor
