#!/usr/bin/env bash
# Atualização mensal: baixa o que é novo, refaz os índices, troca os dados e republica os mapas.
# Exemplo de agendamento (dia 20, quando o CHIRPS do mês anterior já saiu), com crontab -e:
#   0 5 20 * * /caminho/do/projeto/scripts/atualizar.sh >> /var/log/painel-caconde.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."

# Impede duas atualizações ao mesmo tempo. Sem flock (Windows), segue sem a trava.
if command -v flock >/dev/null; then
  exec 9>dados/.atualizando
  flock -n 9 || { echo "Já existe uma atualização rodando."; exit 1; }
fi

passo() { printf '\n[%s] %s\n' "$(date '+%d/%m/%Y %H:%M:%S')" "$*"; }
na_carga() { docker compose run --rm --no-deps -T "$@"; }

passo "Baixando"
na_carga -e ATUALIZAR=1 carga bash ../scripts/baixar-dados.sh
passo "Calculando os índices"
na_carga carga python -m painel_etl preparar
na_carga carga bash ../scripts/preparar-rasters.sh
passo "Gravando no banco"
na_carga carga python -m painel_etl carregar
passo "Publicando os mapas"
na_carga publicacao
passo "Conferindo"
bash scripts/verificar.sh
