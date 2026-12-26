"""Índices de seca e de calor. Só contas, sem ler nem gravar arquivos."""

import numpy as np
import pandas as pd
from scipy.special import gammainc, ndtri

LIMITE_SPI = 3.0


def acumular(chuva: np.ndarray, meses: int) -> np.ndarray:
    """Soma móvel de `meses` no primeiro eixo. O começo, incompleto, vira NaN."""
    chuva = np.asarray(chuva, dtype=float)
    saida = np.full_like(chuva, np.nan)
    if len(chuva) < meses:
        return saida
    janelas = np.lib.stride_tricks.sliding_window_view(chuva, meses, axis=0)
    saida[meses - 1 :] = janelas.sum(axis=-1)
    return saida


def _ajustar_gama(base: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Ajusta a gama pelo método de Thom (1958). Devolve forma, escala e fração de zeros."""
    positivos = np.where(base > 0, base, np.nan)
    validos = np.sum(np.isfinite(base), axis=0)
    zeros = np.sum(base == 0, axis=0) / np.maximum(validos, 1)
    with np.errstate(all="ignore"):
        media = np.nanmean(positivos, axis=0)
        a = np.log(media) - np.nanmean(np.log(positivos), axis=0)
        forma = (1 + np.sqrt(1 + 4 * a / 3)) / (4 * a)
        escala = media / forma
    return forma, escala, zeros


def spi(chuva: np.ndarray, datas: pd.DatetimeIndex, meses: int, base: tuple[int, int]):
    """SPI (McKee et al., 1993) de uma série ou de um cubo [tempo, linha, coluna].

    Cada mês do ano é comparado só com o mesmo mês da base climatológica:
    janeiro com janeiros, julho com julhos.
    """
    acumulada = acumular(chuva, meses)
    resultado = np.full_like(acumulada, np.nan)
    na_base = (datas.year >= base[0]) & (datas.year <= base[1])
    for mes in range(1, 13):
        do_mes = datas.month == mes
        forma, escala, zeros = _ajustar_gama(acumulada[do_mes & na_base])
        valores = acumulada[do_mes]
        with np.errstate(all="ignore"):
            probabilidade = zeros + (1 - zeros) * gammainc(forma, valores / escala)
            resultado[do_mes] = ndtri(probabilidade)
    return np.clip(resultado, -LIMITE_SPI, LIMITE_SPI)


def percentil_do_dia(
    serie: pd.Series, base: tuple[int, int], percentil: float = 90, meia_janela: int = 7
) -> pd.Series:
    """Percentil de cada dia do ano, com janela móvel de 15 dias, no período-base."""
    na_base = serie[(serie.index.year >= base[0]) & (serie.index.year <= base[1])].dropna()
    dia = na_base.index.dayofyear.to_numpy()
    valores = na_base.to_numpy()
    limites = {}
    for alvo in range(1, 367):
        distancia = np.abs(dia - alvo)
        distancia = np.minimum(distancia, 366 - distancia)
        limites[alvo] = np.percentile(valores[distancia <= meia_janela], percentil)
    return pd.Series(serie.index.dayofyear.map(limites), index=serie.index, dtype=float)


def tamanho_da_sequencia(marcados: pd.Series) -> pd.Series:
    """Para cada dia marcado, o tamanho total da sequência em que ele está."""
    marcados = marcados.astype(bool)
    grupo = (marcados != marcados.shift()).cumsum()
    return marcados.groupby(grupo).transform("size").where(marcados, 0)


def calor_mensal(tmax: pd.Series, base: tuple[int, int], minimo_dias: int = 3) -> pd.DataFrame:
    """Resumo mensal do calor. Onda de calor = 3 dias seguidos ou mais acima do P90."""
    limite = percentil_do_dia(tmax, base)
    quente = tmax > limite
    sequencia = tamanho_da_sequencia(quente)
    diario = pd.DataFrame(
        {
            "tmax": tmax,
            "quente": quente,
            "onda": sequencia >= minimo_dias,
            "sequencia": sequencia,
        }
    )
    mensal = diario.resample("MS").agg(
        tmax_media=("tmax", "mean"),
        tmax_absoluta=("tmax", "max"),
        dias_quentes=("quente", "sum"),
        dias_onda=("onda", "sum"),
        maior_sequencia=("sequencia", "max"),
        dias_com_dado=("tmax", "count"),
    )
    return mensal.astype({"dias_quentes": int, "dias_onda": int, "maior_sequencia": int})
