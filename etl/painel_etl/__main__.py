"""Uso: python -m painel_etl [preparar|carregar|tudo]"""

import sys


def principal() -> int:
    etapa = sys.argv[1] if len(sys.argv) > 1 else "tudo"
    if etapa not in ("preparar", "carregar", "tudo"):
        print(__doc__)
        return 2
    if etapa in ("preparar", "tudo"):
        from .preparar import preparar_tudo

        preparar_tudo()
    if etapa in ("carregar", "tudo"):
        from .carregar import carregar_tudo

        carregar_tudo()
    return 0


if __name__ == "__main__":
    sys.exit(principal())
