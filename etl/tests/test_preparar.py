import json

import numpy as np
import pandas as pd
import pytest
import xarray as xr
from shapely.geometry import box

from painel_etl import config, preparar


@pytest.fixture
def grade():
    return xr.DataArray(
        np.zeros((1, 2, 2)),
        dims=("tempo", "lat", "lon"),
        coords={"tempo": [0], "lat": [1.5, 0.5], "lon": [0.5, 1.5]},
    )


def test_pesos_seguem_a_area_dentro_do_municipio(grade):
    # O polígono cobre o pixel de baixo à esquerda inteiro e metade do vizinho.
    pesos = preparar.pesos_por_area(grade, box(0, 0, 1.5, 1))
    assert float(pesos.sum()) == pytest.approx(1)
    assert float(pesos.sel(lat=0.5, lon=0.5)) == pytest.approx(2 / 3)
    assert float(pesos.sel(lat=0.5, lon=1.5)) == pytest.approx(1 / 3)
    assert float(pesos.sel(lat=1.5, lon=0.5)) == 0


@pytest.mark.parametrize(("texto", "esperado"), [("12", 12.0), ("-", 0.0)])
def test_numero_do_sidra(texto, esperado):
    assert preparar._numero(texto) == esperado


@pytest.mark.parametrize("texto", ["...", "..", "X"])
def test_ausencia_de_dado_no_sidra_nao_vira_zero(texto):
    assert np.isnan(preparar._numero(texto))


def test_ler_sidra_usa_a_categoria_especifica(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "BRUTOS", tmp_path)

    def resultado(sexo, idade, valor):
        return {
            "classificacoes": [{"categoria": {"1": sexo}}, {"categoria": {"2": idade}}],
            "series": [{"serie": {"2022": valor}}],
        }

    conteudo = [
        {
            "id": "93",
            "resultados": [
                resultado("Total", "Total", "100"),
                resultado("Total", "0 a 4 anos", "7"),
            ],
        }
    ]
    (tmp_path / "t.json").write_text(json.dumps(conteudo), encoding="utf-8")
    assert preparar._ler_sidra("t.json") == {"93": {"Total": 100.0, "0 a 4 anos": 7.0}}


def test_mes_faltando_interrompe_o_processamento(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "BRUTOS", tmp_path)
    (tmp_path / "chuva").mkdir()
    for mes in ("2020.01", "2020.03"):
        (tmp_path / "chuva" / f"chirps-v3.0.{mes}.tif").touch()
    with pytest.raises(ValueError, match="Faltam meses de chuva"):
        preparar.montar_cubo_de_chuva()


def test_arquivos_processados_do_repositorio_sao_coerentes():
    clima = pd.read_csv(config.PROCESSADOS / "clima_mensal.csv", parse_dates=["mes"])
    assert clima["mes"].is_monotonic_increasing and clima["mes"].is_unique
    assert (clima["chuva_mm"] >= 0).all()
    assert clima["spi_3"].dropna().between(-3, 3).all()
    # A seca de 2014 no Sudeste é bem documentada e precisa aparecer no índice.
    assert clima.set_index("mes").loc["2014-01":"2015-01", "spi_12"].min() < -1.5
