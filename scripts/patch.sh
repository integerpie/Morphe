#!/usr/bin/env bash
set -euo pipefail

WORK_DIR="${WORK_DIR:-work}"
INPUT_DIR="${INPUT_DIR:-input}"
OUT_DIR="${OUT_DIR:-dist}"
CONFIG_FILE="${CONFIG_FILE:-config/apps.json}"

mkdir -p "$WORK_DIR" "$INPUT_DIR" "$OUT_DIR"

CLI_REPO="$(jq -r '.cliRepo' "$CONFIG_FILE")"
DEFAULT_PATCHES_REPO="$(jq -r '.patchesRepo' "$CONFIG_FILE")"
PATCH_CHANNEL="$(jq -r '.patchChannel' "$CONFIG_FILE")"

gh_api() {
  local url="$1"
  if [ -n "${GITHUB_TOKEN:-}" ]; then
    curl -fsSL -H "Authorization: Bearer ${GITHUB_TOKEN}" -H "Accept: application/vnd.github+json" "$url"
  else
    curl -fsSL -H "Accept: application/vnd.github+json" "$url"
  fi
}

get_latest_tag() {
  local repo="$1"
  local channel="$2"
  if [ "$channel" = "prerelease" ]; then
    gh_api "https://api.github.com/repos/${repo}/releases?per_page=10" | jq -r 'map(select(.prerelease == true or .draft == false)) | .[0].tag_name // empty'
  else
    gh_api "https://api.github.com/repos/${repo}/releases/latest" | jq -r '.tag_name // empty'
  fi
}

fetch_release_asset() {
  local repo="$1"
  local channel="$2"
  local pattern="$3"
  local dest="$4"
  local release_json
  if [ "$channel" = "prerelease" ]; then
    release_json="$(gh_api "https://api.github.com/repos/${repo}/releases?per_page=10" | jq 'map(select(.prerelease == true or .draft == false)) | .[0]')"
  else
    release_json="$(gh_api "https://api.github.com/repos/${repo}/releases/latest")"
  fi
  local tag asset_url
  tag="$(printf '%s' "$release_json" | jq -r '.tag_name // "unknown"')"
  asset_url="$(printf '%s' "$release_json" | jq -r --arg pat "$pattern" '.assets[] | select(.name | test($pat)) | .browser_download_url' | head -n 1)"
  if [ -z "$asset_url" ] || [ "$asset_url" = "null" ]; then
    echo "Error: no asset matching $pattern in $repo ($tag)" >&2
    exit 1
  fi
  echo "Downloading $repo ($tag) -> $dest" >&2
  curl -fsSL -o "$dest" "$asset_url"
  printf '%s' "$tag"
}

resolve_patches_repo() {
  local app_repo="$1"
  if [ -n "${PATCHES_REPO_OVERRIDE:-}" ] && [ "${PATCHES_REPO_OVERRIDE}" != "auto" ]; then
    printf '%s' "$PATCHES_REPO_OVERRIDE"
  elif [ -n "$app_repo" ]; then
    printf '%s' "$app_repo"
  else
    printf '%s' "$DEFAULT_PATCHES_REPO"
  fi
}

repo_slug() {
  printf '%s' "$1" | tr '/.' '--'
}

if [ -n "${APP_TARGET_OVERRIDE:-}" ] && [ "${APP_TARGET_OVERRIDE}" != "all_enabled" ]; then
  APP_SELECTOR='.apps[] | select(.id == $target)'
else
  APP_SELECTOR='.apps[] | select(.enabled == true)'
fi

if [ "${CHECK_ONLY:-false}" = "true" ]; then
  FIRST_APP_REPO="$(jq -r --arg target "${APP_TARGET_OVERRIDE:-}" "[$APP_SELECTOR][0].patchesRepo // empty" "$CONFIG_FILE")"
  CHECK_REPO="$(resolve_patches_repo "$FIRST_APP_REPO")"
  PATCHES_TAG="$(get_latest_tag "$CHECK_REPO" "$PATCH_CHANNEL")"
  if [ -z "$PATCHES_TAG" ]; then
    echo "Error: could not resolve latest tag for $CHECK_REPO" >&2
    exit 1
  fi
  TAG_PREFIX="$(repo_slug "$CHECK_REPO")"
  echo "patches_tag=${CHECK_REPO}@${PATCHES_TAG}" >> "${GITHUB_OUTPUT:-/dev/null}"
  echo "release_tag=${TAG_PREFIX}-${PATCHES_TAG#v}" >> "${GITHUB_OUTPUT:-/dev/null}"
  exit 0
fi

CLI_JAR="$WORK_DIR/morphe-desktop-all.jar"
CLI_TAG="$(fetch_release_asset "$CLI_REPO" "stable" "morphe-desktop-.*-all\\.jar$" "$CLI_JAR")"
echo "cli_tag=${CLI_TAG}" >> "${GITHUB_OUTPUT:-/dev/null}"

SPLIT_MERGE_ENABLED="$(jq -r '.splitMerge.enabled // false' "$CONFIG_FILE")"
APKEDITOR_JAR="$WORK_DIR/APKEditor.jar"
if [ "$SPLIT_MERGE_ENABLED" = "true" ]; then
  APKEDITOR_REPO="$(jq -r '.splitMerge.apkEditorRepo // "REAndroid/APKEditor"' "$CONFIG_FILE")"
  SPLIT_MODE="$(jq -r '.splitMerge.mode // "all"' "$CONFIG_FILE")"
  SPLIT_ABIS="$(jq -r '(.splitMerge.abis // []) | map(gsub("-"; "_") | ascii_downcase) | join(" ")' "$CONFIG_FILE")"
  SPLIT_DPIS="$(jq -r '(.splitMerge.dpis // []) | map(ascii_downcase) | join(" ")' "$CONFIG_FILE")"
  SPLIT_LANGS="$(jq -r '(.splitMerge.langs // []) | map(gsub("-"; "_") | ascii_downcase) | join(" ")' "$CONFIG_FILE")"

  case "${SPLIT_MODE_OVERRIDE:-}" in
    all)
      SPLIT_MODE="all"
      ;;
    smaller_arm64_en)
      SPLIT_MODE="filter"
      SPLIT_ABIS="arm64_v8a"
      SPLIT_DPIS=""
      SPLIT_LANGS="en"
      ;;
    smaller_arm64_all_langs)
      SPLIT_MODE="filter"
      SPLIT_ABIS="arm64_v8a"
      SPLIT_DPIS=""
      SPLIT_LANGS=""
      ;;
  esac
  echo "Split merge mode: ${SPLIT_MODE} (abis=[${SPLIT_ABIS:-all}] dpis=[${SPLIT_DPIS:-all}] langs=[${SPLIT_LANGS:-all}])"
  fetch_release_asset "$APKEDITOR_REPO" "stable" "APKEditor-.*\\.jar$" "$APKEDITOR_JAR" >/dev/null
fi

token_in_list() {
  local needle="$1"
  local haystack="$2"
  for item in $haystack; do
    [ "$item" = "$needle" ] && return 0
  done
  return 1
}

merge_split_bundle() {
  local bundle_path="$1"
  local slug="$2"
  local merged_out="$3"
  local raw_dir="$WORK_DIR/split-raw-${slug}"
  local filtered_dir="$WORK_DIR/split-keep-${slug}"
  rm -rf "$raw_dir" "$filtered_dir"
  mkdir -p "$raw_dir" "$filtered_dir"
  unzip -q -o "$bundle_path" -d "$raw_dir"

  if [ "$SPLIT_MODE" = "all" ]; then
    echo "Merging all APK splits from $(basename "$bundle_path")..."
    while IFS= read -r -d '' apk_file; do
      cp "$apk_file" "$filtered_dir/$(basename "$apk_file")"
    done < <(find "$raw_dir" -type f -iname '*.apk' -print0)
    ls -lh "$filtered_dir"
    java -jar "$APKEDITOR_JAR" m -i "$filtered_dir" -o "$merged_out"
    return 0
  fi

  local abi_total=0 abi_kept=0
  local dpi_total=0 dpi_kept=0
  local lang_total=0 lang_kept=0
  local abi_files=() dpi_files=() lang_files=()

  while IFS= read -r -d '' apk_file; do
    local fname token
    fname="$(basename "$apk_file")"
    token="$(printf '%s' "$fname" | sed -nE 's/^(split_)?config\.(.+)\.apk$/\2/Ip' | tr '[:upper:]-' '[:lower:]_')"
    if [ -z "$token" ]; then
      cp "$apk_file" "$filtered_dir/$fname"
      continue
    fi
    case "$token" in
      arm64_v8a|armeabi_v7a|armeabi|x86_64|x86|mips|mips64)
        abi_total=$((abi_total + 1))
        abi_files+=("$apk_file")
        if [ -z "$SPLIT_ABIS" ] || token_in_list "$token" "$SPLIT_ABIS"; then
          cp "$apk_file" "$filtered_dir/$fname"
          abi_kept=$((abi_kept + 1))
        fi
        ;;
      ldpi|mdpi|tvdpi|hdpi|xhdpi|xxhdpi|xxxhdpi|nodpi|anydpi)
        dpi_total=$((dpi_total + 1))
        dpi_files+=("$apk_file")
        if [ -z "$SPLIT_DPIS" ] || token_in_list "$token" "$SPLIT_DPIS"; then
          cp "$apk_file" "$filtered_dir/$fname"
          dpi_kept=$((dpi_kept + 1))
        fi
        ;;
      [a-z][a-z]|[a-z][a-z][a-z]|[a-z][a-z]_[a-z][a-z]|[a-z][a-z]_r[a-z][a-z])
        lang_total=$((lang_total + 1))
        lang_files+=("$apk_file")
        local base_lang="${token%%_*}"
        if [ -z "$SPLIT_LANGS" ] || token_in_list "$token" "$SPLIT_LANGS" || token_in_list "$base_lang" "$SPLIT_LANGS"; then
          cp "$apk_file" "$filtered_dir/$fname"
          lang_kept=$((lang_kept + 1))
        fi
        ;;
      *)
        cp "$apk_file" "$filtered_dir/$fname"
        ;;
    esac
  done < <(find "$raw_dir" -type f -iname '*.apk' -print0)

  if [ "$abi_total" -gt 0 ] && [ "$abi_kept" -eq 0 ]; then
    echo "Warning: no ABI splits matched [$SPLIT_ABIS]; keeping all $abi_total ABI splits."
    for f in "${abi_files[@]}"; do cp "$f" "$filtered_dir/$(basename "$f")"; done
  fi
  if [ "$dpi_total" -gt 0 ] && [ "$dpi_kept" -eq 0 ]; then
    echo "Warning: no DPI splits matched [$SPLIT_DPIS]; keeping all $dpi_total DPI splits."
    for f in "${dpi_files[@]}"; do cp "$f" "$filtered_dir/$(basename "$f")"; done
  fi
  if [ "$lang_total" -gt 0 ] && [ "$lang_kept" -eq 0 ]; then
    echo "Warning: no language splits matched [$SPLIT_LANGS]; keeping all $lang_total language splits."
    for f in "${lang_files[@]}"; do cp "$f" "$filtered_dir/$(basename "$f")"; done
  fi

  echo "Selected splits for $slug:"
  ls -lh "$filtered_dir"
  java -jar "$APKEDITOR_JAR" m -i "$filtered_dir" -o "$merged_out"
}

LAST_PATCHES_SUMMARY=""

while IFS= read -r app; do
  NAME="$(printf '%s' "$app" | jq -r '.name')"
  SLUG="$(printf '%s' "$app" | jq -r '.outputSlug')"
  INPUT_FILE="$(printf '%s' "$app" | jq -r '.inputFileName')"
  VERSION="$(printf '%s' "$app" | jq -r '.version')"
  OPTIONS_FILE="$(printf '%s' "$app" | jq -r '.optionsFile // empty')"
  APP_REPO="$(printf '%s' "$app" | jq -r '.patchesRepo // empty')"

  ACTIVE_REPO="$(resolve_patches_repo "$APP_REPO")"
  REPO_KEY="$(repo_slug "$ACTIVE_REPO")"
  PATCHES_MPP="$WORK_DIR/patches-${REPO_KEY}.mpp"
  TAG_CACHE="$WORK_DIR/patches-${REPO_KEY}.tag"

  if [ ! -f "$PATCHES_MPP" ]; then
    PATCHES_TAG="$(fetch_release_asset "$ACTIVE_REPO" "$PATCH_CHANNEL" "\\.mpp$" "$PATCHES_MPP")"
    printf '%s' "$PATCHES_TAG" > "$TAG_CACHE"
  else
    PATCHES_TAG="$(cat "$TAG_CACHE")"
  fi

  if [ -z "$LAST_PATCHES_SUMMARY" ]; then
    LAST_PATCHES_SUMMARY="${ACTIVE_REPO}@${PATCHES_TAG}"
  fi

  echo "Supported versions from ${ACTIVE_REPO} (${PATCHES_TAG}):"
  java -jar "$CLI_JAR" list-versions -p "$PATCHES_MPP" || true

  PKG_NAME="$(printf '%s' "$app" | jq -r '.packageName')"
  APP_ID="$(printf '%s' "$app" | jq -r '.id')"

  SRC_APK="$INPUT_DIR/$INPUT_FILE"
  if [ ! -f "$SRC_APK" ]; then
    BASE_NAME="${INPUT_FILE%.*}"
    for ext in apk apkm xapk apks; do
      CANDIDATE="$INPUT_DIR/${BASE_NAME}.${ext}"
      if [ -f "$CANDIDATE" ]; then
        SRC_APK="$CANDIDATE"
        break
      fi
    done
  fi
  if [ ! -f "$SRC_APK" ]; then
    # Also match original downloaded filenames like com.duolingo_6.x.apkm or Duolingo-6.x.apk
    MATCHED_FILE="$(find "$INPUT_DIR" -maxdepth 1 -type f \( -iname "*${APP_ID}*.apk" -o -iname "*${APP_ID}*.apkm" -o -iname "*${APP_ID}*.xapk" -o -iname "*${APP_ID}*.apks" -o -iname "*${PKG_NAME}*.apk" -o -iname "*${PKG_NAME}*.apkm" -o -iname "*${PKG_NAME}*.xapk" -o -iname "*${PKG_NAME}*.apks" \) | head -n 1 || true)"
    if [ -n "$MATCHED_FILE" ]; then
      SRC_APK="$MATCHED_FILE"
      echo "Auto-matched source file for $NAME -> $SRC_APK"
    elif [ -n "${APP_TARGET_OVERRIDE:-}" ] && [ "${APP_TARGET_OVERRIDE}" != "all_enabled" ]; then
      SOLE_COUNT="$(find "$INPUT_DIR" -maxdepth 1 -type f \( -iname '*.apk' -o -iname '*.apkm' -o -iname '*.xapk' -o -iname '*.apks' \) | wc -l | tr -d ' ')"
      if [ "$SOLE_COUNT" = "1" ]; then
        SRC_APK="$(find "$INPUT_DIR" -maxdepth 1 -type f \( -iname '*.apk' -o -iname '*.apkm' -o -iname '*.xapk' -o -iname '*.apks' \) | head -n 1)"
        echo "Using sole uploaded file for $NAME -> $SRC_APK"
      fi
    fi
  fi

  if [ "$SPLIT_MERGE_ENABLED" = "true" ] && [ -f "$SRC_APK" ]; then
    case "$SRC_APK" in
      *.apkm|*.xapk|*.apks|*.APKM|*.XAPK|*.APKS)
        MERGED_APK="$WORK_DIR/${SLUG}-merged.apk"
        echo "Found split bundle $SRC_APK; merging before patching..."
        merge_split_bundle "$SRC_APK" "$SLUG" "$MERGED_APK"
        SRC_APK="$MERGED_APK"
        ;;
    esac
  fi

  if [ ! -f "$SRC_APK" ]; then
    echo "Skipping $NAME: no matching file found in $INPUT_DIR."
    continue
  fi

  VERSION_SUFFIX=""
  if [ "$VERSION" != "auto" ] && [ -n "$VERSION" ]; then
    VERSION_SUFFIX="-${VERSION}"
  fi
  OUT_APK="$OUT_DIR/${SLUG}${VERSION_SUFFIX}-${PATCHES_TAG#v}.apk"

  CMD=(java -jar "$CLI_JAR" patch -p "$PATCHES_MPP" -o "$OUT_APK" --temporary-files-path "$WORK_DIR/tmp-${SLUG}")

  if [ -n "$OPTIONS_FILE" ] && [ -f "$OPTIONS_FILE" ]; then
    CMD+=(--options-file "$OPTIONS_FILE")
  fi

  while IFS= read -r patch_name; do
    [ -n "$patch_name" ] && CMD+=(-e "$patch_name")
  done < <(printf '%s' "$app" | jq -r '.enablePatches[]?')

  while IFS= read -r patch_name; do
    [ -n "$patch_name" ] && CMD+=(-d "$patch_name")
  done < <(printf '%s' "$app" | jq -r '.disablePatches[]?')

  if [ -n "${KEYSTORE_PATH:-}" ] && [ -f "$KEYSTORE_PATH" ]; then
    CMD+=(--keystore "$KEYSTORE_PATH" --keystore-password "$KEYSTORE_PASSWORD" --keystore-entry-alias "$KEY_ALIAS" --keystore-entry-password "$KEY_PASSWORD")
  else
    echo "No custom keystore configured; Morphe will sign with an auto-generated temporary key."
  fi

  CMD+=("$SRC_APK")
  echo "Patching $NAME with $ACTIVE_REPO ($PATCHES_TAG) -> $OUT_APK"
  "${CMD[@]}"

  BUILD_TOOLS_DIR="$(find "${ANDROID_HOME:-/usr/local/lib/android/sdk}/build-tools" -maxdepth 1 -mindepth 1 -type d 2>/dev/null | sort -V | tail -n 1 || true)"
  if [ -n "$BUILD_TOOLS_DIR" ] && [ -x "$BUILD_TOOLS_DIR/apksigner" ]; then
    if [ -n "${KEYSTORE_PATH:-}" ] && [ -f "$KEYSTORE_PATH" ] && [ -x "$BUILD_TOOLS_DIR/zipalign" ]; then
      ALIGNED_APK="$WORK_DIR/${SLUG}-aligned.apk"
      echo "Aligning and re-signing with apksigner (v1 + v2 + v3)..."
      "$BUILD_TOOLS_DIR/zipalign" -f -p 4 "$OUT_APK" "$ALIGNED_APK"
      "$BUILD_TOOLS_DIR/apksigner" sign \
        --ks "$KEYSTORE_PATH" \
        --ks-pass env:KEYSTORE_PASSWORD \
        --ks-key-alias "$KEY_ALIAS" \
        --key-pass env:KEY_PASSWORD \
        --v1-signing-enabled true \
        --v2-signing-enabled true \
        --v3-signing-enabled true \
        --out "$OUT_APK" \
        "$ALIGNED_APK"
      rm -f "$ALIGNED_APK" "${OUT_APK}.idsig"
    fi
    echo "Verifying final APK signature..."
    "$BUILD_TOOLS_DIR/apksigner" verify --verbose --print-certs "$OUT_APK"
  else
    echo "Warning: Android build-tools apksigner not found; skipping v1/v2/v3 verification."
  fi
done < <(jq -c --arg target "${APP_TARGET_OVERRIDE:-}" "$APP_SELECTOR" "$CONFIG_FILE")

echo "patches_tag=${LAST_PATCHES_SUMMARY:-unknown}" >> "${GITHUB_OUTPUT:-/dev/null}"

if [ -z "$(find "$OUT_DIR" -maxdepth 1 -name '*.apk' -print -quit)" ]; then
  echo "No APKs were produced. Check that source APK or bundle files exist in $INPUT_DIR." >&2
  exit 1
fi

echo "Generating SHA-256 checksums..."
(cd "$OUT_DIR" && sha256sum *.apk > SHA256SUMS.txt)
ls -lh "$OUT_DIR"
