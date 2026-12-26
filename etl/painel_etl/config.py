"""Caminhos e parâmetros usados em todo o processamento."""

import os
from pathlib import Path

DADOS = Path(os.environ.get("DADOS", Path(__file__).resolve().parents[2] / "dados"))
BRUTOS = DADOS / "brutos"
PROCESSADOS = DADOS / "processados"

COD_CACONDE = "3508702"

# Normal climatológica da OMM: 30 anos.
BASE_INICIO, BASE_FIM = 1991, 2020

# Janelas do SPI, em meses. 3 = seca no solo e na lavoura, 12 = rios e represas.
JANELAS_SPI = (1, 3, 6, 12)

# Quantos meses de mapas de SPI-3 vão para o GeoServer.
MESES_NO_MAPA = 36

# Metros, para medir áreas e distâncias em Caconde (SIRGAS 2000 / UTM 23S).
EPSG_METRICO = 31983
EPSG_GEOGRAFICO = 4674
