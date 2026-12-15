#!/usr/bin/env bash
# Baut die study-buddy-App (dist/) und synchronisiert App + gebaute Lernpakete
# ins private Daten-Volume des Agent-Boards (<AGENT_BOARD_DATA_DIR>/study-buddy).
# Bestehende progress*.json-Dateien auf dem Ziel bleiben erhalten.
#
#   ./sync-board.sh              bauen + ins Cluster-Pod (und lokal, falls vorhanden) synchronisieren
#   ./sync-board.sh --no-build   vorhandenes dist/ ohne Neubau synchronisieren
#   ./sync-board.sh --pod-only   nur ins Cluster-Pod synchronisieren
#   ./sync-board.sh --local-only nur ins lokale Board-Datenverzeichnis synchronisieren
set -euo pipefail
cd "$(dirname "$0")"

CTX=${STUDY_BUDDY_KUBE_CONTEXT:-devmesh}
NS=${STUDY_BUDDY_KUBE_NAMESPACE:-workspace}
BUILD=1
SYNC_POD=1
SYNC_LOCAL=1

for arg in "$@"; do
  case "$arg" in
    --no-build) BUILD=0 ;;
    --pod-only) SYNC_LOCAL=0 ;;
    --local-only) SYNC_POD=0 ;;
    *)
      echo "Unbekannte Option: $arg" >&2
      exit 2
      ;;
  esac
done

if [[ -n "${STUDY_BUDDY_DATA:-}" ]]; then
  DATA_ROOT="$STUDY_BUDDY_DATA"
elif [[ -d "/mnt/f/study-buddy-content/_built" ]]; then
  DATA_ROOT="/mnt/f/study-buddy-content/_built"
else
  DATA_ROOT="$(pwd)/_built"
fi

if [[ ! -f "$DATA_ROOT/index.json" ]]; then
  echo "Fehlendes Paketverzeichnis: $DATA_ROOT/index.json" >&2
  exit 1
fi

if [[ "$BUILD" -eq 1 ]]; then
  npm run build
fi

if [[ ! -f "dist/index.html" ]]; then
  echo "Fehlender Build: dist/index.html (npm run build ausführen)" >&2
  exit 1
fi

sync_local() {
  local target="$1"
  mkdir -p "$target"
  rm -rf "$target/app.tmp" "$target/app.old"
  mkdir -p "$target/app.tmp"
  tar -cf - -C dist . | tar -xf - -C "$target/app.tmp"
  if [[ -d "$target/app" ]]; then mv "$target/app" "$target/app.old"; fi
  mv "$target/app.tmp" "$target/app"
  rm -rf "$target/app.old"

  rm -rf "$target/data.tmp"
  mkdir -p "$target/data.tmp" "$target/data"
  tar --exclude='progress*.json' --exclude='.progress*.tmp' -cf - -C "$DATA_ROOT" . | tar -xf - -C "$target/data.tmp"
  for pkgdir in "$target/data.tmp"/*/; do
    [[ -d "$pkgdir" ]] || continue
    local pkg
    pkg=$(basename "$pkgdir")
    if [[ -d "$target/data/$pkg" ]]; then
      for pf in "$target/data/$pkg"/progress*.json; do
        [[ -f "$pf" ]] && cp -p "$pf" "$pkgdir/"
      done
      rm -rf "$target/data/$pkg.old"
      mv "$target/data/$pkg" "$target/data/$pkg.old"
    fi
    mv "$pkgdir" "$target/data/$pkg"
    rm -rf "$target/data/$pkg.old"
  done
  cp "$target/data.tmp/index.json" "$target/data/index.json"
  rm -rf "$target/data.tmp"
  echo "lokal synchronisiert nach $target"
}

sync_pod() {
  local pod
  pod=$(kubectl --context "$CTX" -n "$NS" get pod -l app=agent-board --field-selector=status.phase=Running -o jsonpath='{.items[0].metadata.name}')
  if [[ -z "$pod" ]]; then
    echo "Kein laufender agent-board-Pod in $CTX/$NS gefunden" >&2
    exit 1
  fi

  tar -cf - -C dist . | kubectl --context "$CTX" -n "$NS" exec -i "$pod" -c app -- \
    sh -c 'set -eu; d="${AGENT_BOARD_DATA_DIR:-/app/data}/study-buddy"; mkdir -p "$d"; rm -rf "$d/app.tmp" "$d/app.old"; mkdir -p "$d/app.tmp"; tar -xf - -C "$d/app.tmp"; [ ! -d "$d/app" ] || mv "$d/app" "$d/app.old"; mv "$d/app.tmp" "$d/app"; rm -rf "$d/app.old"'

  tar --exclude='progress*.json' --exclude='.progress*.tmp' -cf - -C "$DATA_ROOT" . | kubectl --context "$CTX" -n "$NS" exec -i "$pod" -c app -- \
    sh -c 'set -eu
      d="${AGENT_BOARD_DATA_DIR:-/app/data}/study-buddy"
      mkdir -p "$d/data"
      rm -rf "$d/data.tmp"
      mkdir -p "$d/data.tmp"
      tar -xf - -C "$d/data.tmp"
      for pkgdir in "$d/data.tmp"/*/; do
        [ -d "$pkgdir" ] || continue
        pkg=$(basename "$pkgdir")
        if [ -d "$d/data/$pkg" ]; then
          for pf in "$d/data/$pkg"/progress*.json; do
            [ -f "$pf" ] && cp -p "$pf" "$pkgdir/"
          done
          rm -rf "$d/data/$pkg.old"
          mv "$d/data/$pkg" "$d/data/$pkg.old"
        fi
        mv "$pkgdir" "$d/data/$pkg"
        rm -rf "$d/data/$pkg.old"
      done
      cp "$d/data.tmp/index.json" "$d/data/index.json"
      rm -rf "$d/data.tmp"
    '

  echo "Cluster synchronisiert: $pod:/app/data/study-buddy -> https://agent-board.devmesh.korczewski.de/study-buddy"
}

if [[ "$SYNC_POD" -eq 1 ]]; then
  sync_pod
fi

if [[ "$SYNC_LOCAL" -eq 1 ]]; then
  LOCAL_DATA="${STUDY_BUDDY_LOCAL_BOARD_DIR:-$HOME/apps/agent-board/data}"
  if [[ -d "$LOCAL_DATA" ]]; then
    sync_local "$LOCAL_DATA/study-buddy"
  fi
fi
