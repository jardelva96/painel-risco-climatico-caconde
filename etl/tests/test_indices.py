import numpy as np
import pandas as pd
import pytest

from painel_etl.indices import (
    acumular,
    calor_mensal,
    percentil_do_dia,
    spi,
    tamanho_da_sequencia,
)

BASE = (1991, 2020)


@pytest.fixture
def chuva_sintetica():
    datas = pd.date_range("1990-01-01", "2024-12-01", freq="MS")
    sorteio = np.random.default_rng(42)
    sazonal = 120 + 100 * np.cos(2 * np.pi * (datas.month - 1) / 12)
    return sorteio.gamma(shape=4, scale=sazonal / 4), datas


def test_acumular_soma_a_janela_e_deixa_o_comeco_vazio():
    saida = acumular(np.array([1.0, 2.0, 3.0, 4.0]), 3)
    assert np.isnan(saida[:2]).all()
    assert saida[2:].tolist() == [6.0, 9.0]


def test_spi_da_base_tem_media_zero_e_desvio_um(chuva_sintetica):
    chuva, datas = chuva_sintetica
    na_base = (datas.year >= BASE[0]) & (datas.year <= BASE[1])
    valores = spi(chuva, datas, 3, BASE)[na_base]
    assert np.nanmean(valores) == pytest.approx(0, abs=0.05)
    assert np.nanstd(valores) == pytest.approx(1, abs=0.07)


def test_spi_cai_quando_chove_menos(chuva_sintetica):
    chuva, datas = chuva_sintetica
    seca = chuva.copy()
    seca[-3:] = seca[-3:] * 0.1
    assert spi(seca, datas, 3, BASE)[-1] < -2
    assert spi(seca, datas, 3, BASE)[-1] < spi(chuva, datas, 3, BASE)[-1]


def test_spi_aceita_meses_sem_chuva(chuva_sintetica):
    chuva, datas = chuva_sintetica
    chuva = np.where(datas.month == 7, np.where(datas.year % 3 == 0, 0, chuva), chuva)
    valores = spi(chuva, datas, 1, BASE)
    assert np.isfinite(valores).all()


def test_spi_do_mapa_e_igual_ao_da_serie(chuva_sintetica):
    chuva, datas = chuva_sintetica
    cubo = np.repeat(chuva[:, None, None], 4, axis=1).reshape(-1, 2, 2)
    np.testing.assert_allclose(spi(cubo, datas, 6, BASE)[:, 1, 0], spi(chuva, datas, 6, BASE))


def test_sequencia_conta_dias_seguidos():
    dias = pd.Series([True, True, False, True, True, True, False])
    assert tamanho_da_sequencia(dias).tolist() == [2, 2, 0, 3, 3, 3, 0]


def test_percentil_do_dia_atravessa_a_virada_do_ano():
    datas = pd.date_range("1991-01-01", "2020-12-31")
    serie = pd.Series(25.0, index=datas)
    serie[datas.month == 12] = 35.0
    limite = percentil_do_dia(serie, BASE)
    # Em 1º de janeiro a janela de 15 dias inclui os últimos dias de dezembro.
    assert limite["2000-01-01"] == 35.0
    assert limite["2000-06-01"] == 25.0


def test_onda_de_calor_exige_tres_dias_seguidos():
    datas = pd.date_range("1991-01-01", "2021-12-31")
    sorteio = np.random.default_rng(7)
    serie = pd.Series(28 + sorteio.normal(0, 1, len(datas)), index=datas)
    serie["2021-03-01":"2021-03-31"] = 25.0
    serie["2021-03-05":"2021-03-06"] = 40.0
    serie["2021-03-10":"2021-03-13"] = 40.0
    marco = calor_mensal(serie, BASE).loc["2021-03-01"]
    assert marco["dias_quentes"] == 6
    assert marco["dias_onda"] == 4
    assert marco["maior_sequencia"] == 4
