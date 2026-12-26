"""Transforma os arquivos brutos em arquivos pequenos, prontos para o banco e o GeoServer."""

import json
import shutil
import zipfile
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import rasterio
import xarray as xr
from rasterio.features import geometry_mask
from rasterio.transform import from_origin
from rasterio.windows import from_bounds
from rasterio.windows import transform as transform_da_janela
from shapely.geometry import box

from . import config, indices

# Espécies de endereço no cadastro do IBGE (CNEFE).
PROPRIEDADE_RURAL, ENSINO, SAUDE = "3", "4", "5"

# Só serviços públicos de saúde: consultório particular traz nome de pessoa.
ESCOLA_FECHADA = r"ABANDONADA|DESATIVADA|RUINAS"
SAUDE_PUBLICA = r"\b(?:UBS|POSTO DE SAUDE|CENTRO DE SAUDE|UNIDADE DE SAUDE|SANTA CASA)\b"

COLUNAS_IDADE = {"V01031": "criancas", "V01040": "idosos_60_69", "V01041": "idosos_70"}


def preparar_tudo() -> None:
    config.PROCESSADOS.mkdir(parents=True, exist_ok=True)
    municipios = preparar_municipios()
    caconde = municipios.loc[municipios["cod"] == config.COD_CACONDE, "geometry"].iloc[0]
    enderecos = ler_enderecos()
    preparar_setores(enderecos)
    preparar_equipamentos(enderecos)
    cubo = montar_cubo_de_chuva()
    preparar_clima(cubo, caconde)
    preparar_mapas_spi(cubo)
    preparar_socioeconomico()


# Território ------------------------------------------------------------------


def preparar_municipios() -> gpd.GeoDataFrame:
    """Caconde e os municípios que fazem divisa, dos dois lados (SP e MG)."""
    malhas = [
        gpd.read_file(f"zip://{config.BRUTOS / f'{uf}_Municipios_2022.zip'}") for uf in ("SP", "MG")
    ]
    todos = pd.concat(malhas, ignore_index=True)
    caconde = todos.loc[todos["CD_MUN"] == config.COD_CACONDE, "geometry"].iloc[0]
    vizinhos = todos[todos.intersects(caconde.buffer(0.001))]
    saida = gpd.GeoDataFrame(
        {
            "cod": vizinhos["CD_MUN"],
            "nome": vizinhos["NM_MUN"],
            "uf": vizinhos["SIGLA_UF"],
            "area_km2": vizinhos["AREA_KM2"].astype(float),
        },
        geometry=vizinhos.geometry,
        crs=todos.crs,
    )
    _gravar_gpkg(saida, "municipios")
    print(f"municípios: {len(saida)}")
    return saida


def ler_enderecos() -> pd.DataFrame:
    """Cadastro de endereços do Censo 2022, já com o setor no mesmo formato da malha."""
    enderecos = pd.read_csv(
        config.BRUTOS / f"{config.COD_CACONDE}_CACONDE.zip",
        sep=";",
        encoding="latin-1",
        dtype=str,
        usecols=["COD_SETOR", "COD_ESPECIE", "DSC_ESTABELECIMENTO", "LATITUDE", "LONGITUDE"],
    )
    enderecos["COD_SETOR"] = enderecos["COD_SETOR"].str[:15]
    return enderecos


def preparar_setores(enderecos: pd.DataFrame) -> None:
    """Setores censitários com idade, água, propriedades rurais e altitude."""
    malha = gpd.read_file(
        f"zip://{config.BRUTOS / 'SP_setores_CD2022.zip'}",
        where=f"CD_MUN = '{config.COD_CACONDE}'",
    )
    setores = gpd.GeoDataFrame(
        {
            "cod": malha["CD_SETOR"],
            "situacao": malha["SITUACAO"].fillna("Água"),  # setor da represa
            "distrito": malha["NM_DIST"],
            "area_km2": malha["AREA_KM2"].astype(float),
        },
        geometry=malha.geometry,
        crs=malha.crs,
    ).set_index("cod")

    idade = _ler_agregado(
        "Agregados_por_setores_demografia_BR.zip", ["V01006", *COLUNAS_IDADE], setores.index
    )
    setores["pessoas"] = idade["V01006"]
    setores["criancas"] = idade["V01031"]
    # Com um dos grupos em sigilo, a soma também fica sem valor: não se completa com zero.
    setores["idosos"] = idade["V01040"] + idade["V01041"]

    agua = _ler_agregado(
        "Agregados_por_setores_caracteristicas_domicilio2_BR_20250417.zip",
        [f"V{n:05d}" for n in range(111, 119)],
        setores.index,
    )
    # Valores em sigilo (contagens muito pequenas) ficam fora das duas somas.
    setores["domicilios_agua"] = agua.sum(axis=1, min_count=1)
    setores["domicilios_sem_rede"] = setores["domicilios_agua"] - agua["V00111"].fillna(0)

    propriedades = enderecos.loc[enderecos["COD_ESPECIE"] == PROPRIEDADE_RURAL, "COD_SETOR"]
    setores["propriedades"] = propriedades.value_counts().reindex(setores.index, fill_value=0)

    relevo = config.BRUTOS / "relevo.tif"
    setores["altitude_m"] = [
        round(_media_no_poligono(relevo, g)) for g in setores.geometry.to_crs(4326)
    ]

    _gravar_gpkg(setores.reset_index(), "setores")
    print(f"setores: {len(setores)}, pessoas: {setores['pessoas'].sum():.0f}")


def preparar_equipamentos(enderecos: pd.DataFrame) -> None:
    """Escolas e serviços públicos de saúde, que importam no preparo para seca e calor."""
    nome = enderecos["DSC_ESTABELECIMENTO"].fillna("").str.strip()
    escola = (enderecos["COD_ESPECIE"] == ENSINO) & ~nome.str.contains(ESCOLA_FECHADA)
    saude = (enderecos["COD_ESPECIE"] == SAUDE) & nome.str.contains(SAUDE_PUBLICA)
    escolhidos = enderecos[(escola | saude) & (nome != "")]
    pontos = gpd.GeoDataFrame(
        {
            "tipo": np.where(escola[escolhidos.index], "escola", "saude"),
            "nome": nome[escolhidos.index].str.title(),
        },
        geometry=gpd.points_from_xy(
            escolhidos["LONGITUDE"].astype(float), escolhidos["LATITUDE"].astype(float)
        ),
        crs=config.EPSG_GEOGRAFICO,
    ).drop_duplicates(["tipo", "nome"])
    _gravar_gpkg(pontos, "equipamentos")
    print(f"escolas e saúde: {pontos['tipo'].value_counts().to_dict()}")


def _ler_agregado(arquivo: str, colunas: list[str], setores: pd.Index) -> pd.DataFrame:
    """Lê do zip nacional só os setores pedidos. O IBGE troca por X o valor em sigilo."""
    with zipfile.ZipFile(config.BRUTOS / arquivo) as pacote:
        with pacote.open(pacote.namelist()[0]) as csv:
            cabecalho = csv.readline().decode("latin-1").strip().replace('"', "").split(";")
        chave = cabecalho[0]  # "CD_setor" em uma tabela, "setor" em outra
        partes = []
        with pacote.open(pacote.namelist()[0]) as csv:
            for bloco in pd.read_csv(
                csv,
                sep=";",
                encoding="latin-1",
                usecols=[chave, *colunas],
                dtype=str,
                chunksize=100_000,
            ):
                partes.append(bloco[bloco[chave].isin(setores)])
    tabela = pd.concat(partes).set_index(chave)
    return tabela.apply(pd.to_numeric, errors="coerce").reindex(setores)


def _recorte(caminho: Path, poligono) -> tuple[np.ndarray, np.ndarray]:
    """Pixels do raster na área do polígono e a máscara de quem está dentro."""
    with rasterio.open(caminho) as raster:
        janela = from_bounds(*poligono.bounds, raster.transform).round_offsets().round_lengths()
        valores = raster.read(1, window=janela)
        transformacao = transform_da_janela(janela, raster.transform)
    dentro = geometry_mask([poligono], valores.shape, transformacao, invert=True, all_touched=True)
    return valores, dentro


def _media_no_poligono(caminho: Path, poligono) -> float:
    valores, dentro = _recorte(caminho, poligono)
    return float(valores[dentro].mean())


# Clima -----------------------------------------------------------------------


def montar_cubo_de_chuva() -> xr.DataArray:
    """Empilha os GeoTIFF mensais do CHIRPS em um NetCDF [tempo, lat, lon]."""
    arquivos = sorted((config.BRUTOS / "chuva").glob("chirps-v3.0.*.tif"))
    datas = pd.to_datetime([a.name[12:19] for a in arquivos], format="%Y.%m")
    esperadas = pd.date_range(datas[0], datas[-1], freq="MS")
    if len(esperadas) != len(datas):
        raise ValueError(f"Faltam meses de chuva: {list(esperadas.difference(datas))}")

    camadas = []
    for arquivo in arquivos:
        with rasterio.open(arquivo) as raster:
            valores = raster.read(1).astype("float32")
            camadas.append(np.where(valores < 0, np.nan, valores))
            t, altura, largura = raster.transform, raster.height, raster.width
    cubo = xr.DataArray(
        np.stack(camadas),
        dims=("tempo", "lat", "lon"),
        coords={
            "tempo": datas,
            "lat": np.round(t.f + t.e * (np.arange(altura) + 0.5), 3),
            "lon": np.round(t.c + t.a * (np.arange(largura) + 0.5), 3),
        },
        name="chuva",
        attrs={"units": "mm", "long_name": "Chuva acumulada no mês", "source": "CHIRPS v3.0"},
    )
    cubo.to_netcdf(
        config.PROCESSADOS / "chuva_mensal.nc",
        encoding={"chuva": {"zlib": True, "complevel": 5, "dtype": "float32"}},
    )
    print(f"chuva: {len(datas)} meses, de {datas[0]:%m/%Y} a {datas[-1]:%m/%Y}")
    return cubo


def pesos_por_area(cubo: xr.DataArray, poligono) -> xr.DataArray:
    """Fração da área do município que cai em cada pixel. A soma dá 1."""
    passo = float(cubo.lon[1] - cubo.lon[0]) / 2
    fracoes = [
        [
            box(lon - passo, lat - passo, lon + passo, lat + passo).intersection(poligono).area
            for lon in cubo.lon.values
        ]
        for lat in cubo.lat.values
    ]
    pesos = xr.DataArray(fracoes, dims=("lat", "lon"), coords={"lat": cubo.lat, "lon": cubo.lon})
    return pesos / pesos.sum()


def preparar_clima(cubo: xr.DataArray, caconde) -> None:
    """Série mensal do município: chuva, SPI e calor."""
    base = (config.BASE_INICIO, config.BASE_FIM)
    chuva = (cubo * pesos_por_area(cubo, caconde)).sum(("lat", "lon")).to_series()
    mensal = pd.DataFrame({"chuva_mm": chuva})

    na_base = chuva[(chuva.index.year >= base[0]) & (chuva.index.year <= base[1])]
    normal = na_base.groupby(na_base.index.month).mean()
    mensal["chuva_normal_mm"] = mensal.index.month.map(normal)
    for meses in config.JANELAS_SPI:
        mensal[f"spi_{meses}"] = indices.spi(chuva.to_numpy(), chuva.index, meses, base)

    with xr.open_dataset(config.BRUTOS / "temperatura_diaria.nc") as arquivo:
        tmax = arquivo["T2M_MAX"].squeeze(drop=True).to_series()
    tmax = tmax.where(tmax > -90).dropna()
    calor = indices.calor_mensal(tmax, base)
    # Mês incompleto não entra: subestimaria os dias de calor.
    calor = calor[calor["dias_com_dado"] >= calor.index.days_in_month - 1]

    mensal = mensal.join(calor.drop(columns="dias_com_dado"))
    mensal.index.name = "mes"
    mensal.round(3).to_csv(config.PROCESSADOS / "clima_mensal.csv", date_format="%Y-%m-%d")
    ultimo = mensal.iloc[-1]
    print(f"clima: último mês {mensal.index[-1]:%m/%Y}, SPI-3 {ultimo['spi_3']:.2f}")


def preparar_mapas_spi(cubo: xr.DataArray) -> None:
    """Um GeoTIFF de SPI-3 por mês. O nome leva a data, lida pelo GeoServer."""
    pasta = config.PROCESSADOS / "spi3"
    shutil.rmtree(pasta, ignore_errors=True)
    pasta.mkdir()
    datas = cubo.indexes["tempo"]
    valores = indices.spi(cubo.values, datas, 3, (config.BASE_INICIO, config.BASE_FIM))
    passo = float(cubo.lon[1] - cubo.lon[0])
    transformacao = from_origin(
        float(cubo.lon[0]) - passo / 2, float(cubo.lat[0]) + passo / 2, passo, passo
    )
    for data, camada in list(zip(datas, valores, strict=True))[-config.MESES_NO_MAPA :]:
        with rasterio.open(
            pasta / f"spi3_{data:%Y%m%d}.tif",
            "w",
            driver="GTiff",
            height=camada.shape[0],
            width=camada.shape[1],
            count=1,
            dtype="float32",
            crs="EPSG:4326",
            transform=transformacao,
            nodata=-9999,
            compress="deflate",
        ) as destino:
            destino.write(np.nan_to_num(camada, nan=-9999).astype("float32"), 1)
    print(f"mapas de SPI-3: {config.MESES_NO_MAPA}")


# Sociedade e economia --------------------------------------------------------


def preparar_socioeconomico() -> None:
    idade = _ler_sidra("populacao_idade.json")["93"]
    total = idade.pop("Total")
    criancas = idade.pop("0 a 4 anos")
    situacao = _ler_sidra("populacao_situacao.json")["93"]
    agua = _ler_sidra("abastecimento_agua.json")["381"]
    com_rede = next(v for k, v in agua.items() if k.startswith("Possui ligação"))
    # O IBGE publica o PIB antes do valor por setor: usa o último ano com tudo.
    contas = pd.DataFrame(_series_do_sidra("pib.json")).dropna()
    ano_pib, pib = int(contas.index[-1]), contas.iloc[-1]

    linhas = [
        ("populacao", "População", total, "pessoas", 2022, "IBGE, tabela 9514"),
        ("criancas", "Crianças de 0 a 4 anos", criancas, "pessoas", 2022, "IBGE, tabela 9514"),
        ("idosos", "60 anos ou mais", sum(idade.values()), "pessoas", 2022, "IBGE, tabela 9514"),
        ("rural", "Moram na zona rural", situacao["Rural"], "pessoas", 2022, "IBGE, tabela 9923"),
        (
            "sem_rede_agua",
            "Domicílios que não usam a rede de água",
            agua["Total"] - com_rede,
            "domicílios",
            2022,
            "IBGE, tabela 6803",
        ),
        (
            "domicilios",
            "Domicílios ocupados",
            agua["Total"],
            "domicílios",
            2022,
            "IBGE, tabela 6803",
        ),
        ("pib", "PIB", pib["37"], "mil reais", ano_pib, "IBGE, tabela 5938"),
        ("vab", "Valor adicionado total", pib["498"], "mil reais", ano_pib, "IBGE, tabela 5938"),
        ("vab_agro", "Agropecuária", pib["513"], "mil reais", ano_pib, "IBGE, tabela 5938"),
        ("vab_industria", "Indústria", pib["517"], "mil reais", ano_pib, "IBGE, tabela 5938"),
        ("vab_servicos", "Serviços", pib["6575"], "mil reais", ano_pib, "IBGE, tabela 5938"),
        ("vab_publico", "Setor público", pib["525"], "mil reais", ano_pib, "IBGE, tabela 5938"),
    ]
    pd.DataFrame(linhas, columns=["codigo", "nome", "valor", "unidade", "ano", "fonte"]).to_csv(
        config.PROCESSADOS / "indicadores.csv", index=False
    )

    cafe = pd.DataFrame(_series_do_sidra("cafe.json")).rename(
        columns={
            "2313": "area_ha",
            "214": "producao_t",
            "112": "rendimento_kg_ha",
            "215": "valor_mil_reais",
        }
    )
    cafe.index = cafe.index.astype(int)
    # Até 2001 o IBGE contava o café em coco; desde 2002, o grão beneficiado.
    cafe.loc[2002:].dropna(how="all").to_csv(config.PROCESSADOS / "cafe.csv", index_label="ano")
    print(f"população: {total:.0f}, café até {cafe.index.max()}")


def _abrir_json(arquivo: str) -> list[dict]:
    return json.loads((config.BRUTOS / arquivo).read_text(encoding="utf-8"))


def _numero(texto: str) -> float:
    """No SIDRA, traço é zero; reticências, ponto duplo e X são ausência de dado."""
    if texto == "-":
        return 0.0
    return float(pd.to_numeric(texto, errors="coerce"))


def _ler_sidra(arquivo: str) -> dict[str, dict[str, float]]:
    """{variável: {categoria: valor}}, usando a categoria mais específica do resultado."""
    saida = {}
    for variavel in _abrir_json(arquivo):
        categorias = {}
        for resultado in variavel["resultados"]:
            nomes = [next(iter(c["categoria"].values())) for c in resultado["classificacoes"]]
            especificos = [n for n in nomes if n != "Total"]
            nome = especificos[0] if especificos else ("Total" if nomes else "")
            serie = resultado["series"][0]["serie"]
            categorias[nome] = _numero(serie[max(serie)])
        saida[variavel["id"]] = categorias
    return saida


def _series_do_sidra(arquivo: str) -> dict[str, dict[str, float]]:
    return {
        v["id"]: {
            ano: _numero(valor) for ano, valor in v["resultados"][0]["series"][0]["serie"].items()
        }
        for v in _abrir_json(arquivo)
    }


def _gravar_gpkg(tabela: gpd.GeoDataFrame, nome: str) -> None:
    destino = config.PROCESSADOS / f"{nome}.gpkg"
    destino.unlink(missing_ok=True)
    tabela.to_file(destino, layer=nome, driver="GPKG")
