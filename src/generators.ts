import { GeneratedFile, TargetApp, WorkflowConfig } from './types';

function splitPatchList(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildAppsJson(config: WorkflowConfig): string {
  const splitLangs = splitPatchList(config.splitLangs).map((l) => l.toLowerCase().replace(/-/g, '_'));
  const payload = {
    cliRepo: config.cliRepo.trim() || 'MorpheApp/morphe-desktop',
    patchesRepo: config.patchesRepo.trim() || 'MorpheApp/morphe-patches',
    patchChannel: config.patchChannel,
    ...(config.mergeSplitBundles
      ? {
          splitMerge: {
            enabled: true,
            apkEditorRepo: config.apkEditorRepo.trim() || 'REAndroid/APKEditor',
            mode: config.splitFilterMode,
            abis: config.splitFilterMode === 'filter' ? config.splitAbis : [],
            dpis: config.splitFilterMode === 'filter' ? config.splitDpis : [],
            langs: config.splitFilterMode === 'filter' ? splitLangs : [],
          },
        }
      : {}),
    apps: config.apps.map((app) => ({
      id: app.id,
      name: app.name,
      packageName: app.packageName,
      outputSlug: app.outputSlug,
      enabled: app.enabled,
      inputFileName: app.inputFileName,
      version: app.versionMode === 'pinned' && app.pinnedVersion.trim() ? app.pinnedVersion.trim() : 'auto',
      optionsFile: app.useOptionsFile ? `config/options/${app.id}.json` : null,
      enablePatches: splitPatchList(app.enablePatches),
      disablePatches: splitPatchList(app.disablePatches),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

function buildOptionsExample(config: WorkflowConfig): string {
  const enabledApps = config.apps.filter((app) => app.enabled);
  const samplePackage = enabledApps[0]?.packageName ?? 'com.google.android.youtube';
  return JSON.stringify(
    {
      _comment: `Generate real per-app options using: java -jar morphe-desktop-all.jar options-create -p patches.mpp -o config/options/${enabledApps[0]?.id ?? 'youtube'}.json -f ${samplePackage}`,
      packageName: samplePackage,
      patches: [
        {
          name: 'Example patch name',
          enabled: true,
          options: {},
        },
      ],
    },
    null,
    2,
  );
}

function buildPatchScript(config: WorkflowConfig): string {
  const lines: string[] = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    'WORK_DIR="${WORK_DIR:-work}"',
    'INPUT_DIR="${INPUT_DIR:-input}"',
    'OUT_DIR="${OUT_DIR:-dist}"',
    'CONFIG_FILE="${CONFIG_FILE:-config/apps.json}"',
    '',
    'mkdir -p "$WORK_DIR" "$INPUT_DIR" "$OUT_DIR"',
    '',
    'CLI_REPO="$(jq -r \'.cliRepo\' "$CONFIG_FILE")"',
    'PATCHES_REPO="$(jq -r \'.patchesRepo\' "$CONFIG_FILE")"',
    'PATCH_CHANNEL="$(jq -r \'.patchChannel\' "$CONFIG_FILE")"',
    '',
    'gh_api() {',
    '  local url="$1"',
    '  if [ -n "${GITHUB_TOKEN:-}" ]; then',
    '    curl -fsSL -H "Authorization: Bearer ${GITHUB_TOKEN}" -H "Accept: application/vnd.github+json" "$url"',
    '  else',
    '    curl -fsSL -H "Accept: application/vnd.github+json" "$url"',
    '  fi',
    '}',
    '',
    'fetch_release_asset() {',
    '  local repo="$1"',
    '  local channel="$2"',
    '  local pattern="$3"',
    '  local dest="$4"',
    '  local release_json',
    '  if [ "$channel" = "prerelease" ]; then',
    '    release_json="$(gh_api "https://api.github.com/repos/${repo}/releases?per_page=10" | jq \'map(select(.prerelease == true or .draft == false)) | .[0]\')"',
    '  else',
    '    release_json="$(gh_api "https://api.github.com/repos/${repo}/releases/latest")"',
    '  fi',
    '  local tag asset_url',
    '  tag="$(printf \'%s\' "$release_json" | jq -r \'.tag_name // "unknown"\')"',
    '  asset_url="$(printf \'%s\' "$release_json" | jq -r --arg pat "$pattern" \'.assets[] | select(.name | test($pat)) | .browser_download_url\' | head -n 1)"',
    '  if [ -z "$asset_url" ] || [ "$asset_url" = "null" ]; then',
    '    echo "Error: no asset matching $pattern in $repo ($tag)" >&2',
    '    exit 1',
    '  fi',
    '  echo "Downloading $repo ($tag) -> $dest" >&2',
    '  curl -fsSL -o "$dest" "$asset_url"',
    '  printf \'%s\' "$tag"',
    '}',
    '',
    'CLI_JAR="$WORK_DIR/morphe-desktop-all.jar"',
    'PATCHES_MPP="$WORK_DIR/patches.mpp"',
    '',
    'if [ "${CHECK_ONLY:-false}" = "true" ]; then',
    '  if [ "$PATCH_CHANNEL" = "prerelease" ]; then',
    '    PATCHES_TAG="$(gh_api "https://api.github.com/repos/${PATCHES_REPO}/releases?per_page=10" | jq -r \'map(select(.prerelease == true or .draft == false)) | .[0].tag_name // empty\')"',
    '  else',
    '    PATCHES_TAG="$(gh_api "https://api.github.com/repos/${PATCHES_REPO}/releases/latest" | jq -r \'.tag_name // empty\')"',
    '  fi',
    '  if [ -z "$PATCHES_TAG" ]; then',
    '    echo "Error: could not resolve latest tag for $PATCHES_REPO" >&2',
    '    exit 1',
    '  fi',
    '  echo "patches_tag=${PATCHES_TAG}" >> "${GITHUB_OUTPUT:-/dev/null}"',
    '  echo "release_tag=patches-${PATCHES_TAG#v}" >> "${GITHUB_OUTPUT:-/dev/null}"',
    '  exit 0',
    'fi',
    '',
    'CLI_TAG="$(fetch_release_asset "$CLI_REPO" "stable" "morphe-desktop-.*-all\\\\.jar$" "$CLI_JAR")"',
    'PATCHES_TAG="$(fetch_release_asset "$PATCHES_REPO" "$PATCH_CHANNEL" "patches-.*\\\\.mpp$" "$PATCHES_MPP")"',
    '',
    'echo "cli_tag=${CLI_TAG}" >> "${GITHUB_OUTPUT:-/dev/null}"',
    'echo "patches_tag=${PATCHES_TAG}" >> "${GITHUB_OUTPUT:-/dev/null}"',
    '',
  ];

  if (config.mergeSplitBundles) {
    lines.push(
      'SPLIT_MERGE_ENABLED="$(jq -r \'.splitMerge.enabled // false\' "$CONFIG_FILE")"',
      'APKEDITOR_JAR="$WORK_DIR/APKEditor.jar"',
      'if [ "$SPLIT_MERGE_ENABLED" = "true" ]; then',
      '  APKEDITOR_REPO="$(jq -r \'.splitMerge.apkEditorRepo // "REAndroid/APKEditor"\' "$CONFIG_FILE")"',
      '  SPLIT_MODE="$(jq -r \'.splitMerge.mode // "filter"\' "$CONFIG_FILE")"',
      '  SPLIT_ABIS="$(jq -r \'(.splitMerge.abis // []) | map(gsub("-"; "_") | ascii_downcase) | join(" ")\' "$CONFIG_FILE")"',
      '  SPLIT_DPIS="$(jq -r \'(.splitMerge.dpis // []) | map(ascii_downcase) | join(" ")\' "$CONFIG_FILE")"',
      '  SPLIT_LANGS="$(jq -r \'(.splitMerge.langs // []) | map(gsub("-"; "_") | ascii_downcase) | join(" ")\' "$CONFIG_FILE")"',
      '  fetch_release_asset "$APKEDITOR_REPO" "stable" "APKEditor-.*\\\\.jar$" "$APKEDITOR_JAR" >/dev/null',
      'fi',
      '',
      'token_in_list() {',
      '  local needle="$1"',
      '  local haystack="$2"',
      '  for item in $haystack; do',
      '    [ "$item" = "$needle" ] && return 0',
      '  done',
      '  return 1',
      '}',
      '',
      'merge_split_bundle() {',
      '  local bundle_path="$1"',
      '  local slug="$2"',
      '  local merged_out="$3"',
      '  local raw_dir="$WORK_DIR/split-raw-${slug}"',
      '  local filtered_dir="$WORK_DIR/split-keep-${slug}"',
      '  rm -rf "$raw_dir" "$filtered_dir"',
      '  mkdir -p "$raw_dir" "$filtered_dir"',
      '  unzip -q -o "$bundle_path" -d "$raw_dir"',
      '',
      '  if [ "$SPLIT_MODE" = "all" ]; then',
      '    echo "Merging all splits from $(basename "$bundle_path")..."',
      '    java -jar "$APKEDITOR_JAR" m -i "$raw_dir" -o "$merged_out"',
      '    return 0',
      '  fi',
      '',
      '  local abi_total=0 abi_kept=0',
      '  local dpi_total=0 dpi_kept=0',
      '  local lang_total=0 lang_kept=0',
      '  local abi_files=() dpi_files=() lang_files=()',
      '',
      '  while IFS= read -r -d \'\' apk_file; do',
      '    local fname token',
      '    fname="$(basename "$apk_file")"',
      '    token="$(printf \'%s\' "$fname" | sed -nE \'s/^(split_)?config\\.(.+)\\.apk$/\\2/Ip\' | tr \'[:upper:]-\' \'[:lower:]_\')"',
      '    if [ -z "$token" ]; then',
      '      # Always keep base.apk and any non-config feature splits',
      '      cp "$apk_file" "$filtered_dir/$fname"',
      '      continue',
      '    fi',
      '    case "$token" in',
      '      arm64_v8a|armeabi_v7a|armeabi|x86_64|x86|mips|mips64)',
      '        abi_total=$((abi_total + 1))',
      '        abi_files+=("$apk_file")',
      '        if [ -z "$SPLIT_ABIS" ] || token_in_list "$token" "$SPLIT_ABIS"; then',
      '          cp "$apk_file" "$filtered_dir/$fname"',
      '          abi_kept=$((abi_kept + 1))',
      '        fi',
      '        ;;',
      '      ldpi|mdpi|tvdpi|hdpi|xhdpi|xxhdpi|xxxhdpi|nodpi|anydpi)',
      '        dpi_total=$((dpi_total + 1))',
      '        dpi_files+=("$apk_file")',
      '        if [ -z "$SPLIT_DPIS" ] || token_in_list "$token" "$SPLIT_DPIS"; then',
      '          cp "$apk_file" "$filtered_dir/$fname"',
      '          dpi_kept=$((dpi_kept + 1))',
      '        fi',
      '        ;;',
      '      [a-z][a-z]|[a-z][a-z][a-z]|[a-z][a-z]_[a-z][a-z]|[a-z][a-z]_r[a-z][a-z])',
      '        lang_total=$((lang_total + 1))',
      '        lang_files+=("$apk_file")',
      '        local base_lang="${token%%_*}"',
      '        if [ -z "$SPLIT_LANGS" ] || token_in_list "$token" "$SPLIT_LANGS" || token_in_list "$base_lang" "$SPLIT_LANGS"; then',
      '          cp "$apk_file" "$filtered_dir/$fname"',
      '          lang_kept=$((lang_kept + 1))',
      '        fi',
      '        ;;',
      '      *)',
      '        cp "$apk_file" "$filtered_dir/$fname"',
      '        ;;',
      '    esac',
      '  done < <(find "$raw_dir" -type f -iname \'*.apk\' -print0)',
      '',
      '  # Safety fallbacks so missing filters never strip required splits',
      '  if [ "$abi_total" -gt 0 ] && [ "$abi_kept" -eq 0 ]; then',
      '    echo "Warning: no ABI splits matched [$SPLIT_ABIS]; keeping all $abi_total ABI splits."',
      '    for f in "${abi_files[@]}"; do cp "$f" "$filtered_dir/$(basename "$f")"; done',
      '  fi',
      '  if [ "$dpi_total" -gt 0 ] && [ "$dpi_kept" -eq 0 ]; then',
      '    echo "Warning: no DPI splits matched [$SPLIT_DPIS]; keeping all $dpi_total DPI splits."',
      '    for f in "${dpi_files[@]}"; do cp "$f" "$filtered_dir/$(basename "$f")"; done',
      '  fi',
      '  if [ "$lang_total" -gt 0 ] && [ "$lang_kept" -eq 0 ]; then',
      '    echo "Warning: no language splits matched [$SPLIT_LANGS]; keeping all $lang_total language splits."',
      '    for f in "${lang_files[@]}"; do cp "$f" "$filtered_dir/$(basename "$f")"; done',
      '  fi',
      '',
      '  echo "Selected splits for $slug:"',
      '  ls -lh "$filtered_dir"',
      '  java -jar "$APKEDITOR_JAR" m -i "$filtered_dir" -o "$merged_out"',
      '}',
      '',
    );
  }

  lines.push(
    'echo "Supported versions from $PATCHES_TAG:"',
    'java -jar "$CLI_JAR" list-versions -p "$PATCHES_MPP" || true',
    '',
    'jq -c \'.apps[] | select(.enabled == true)\' "$CONFIG_FILE" | while IFS= read -r app; do',
    '  NAME="$(printf \'%s\' "$app" | jq -r \'.name\')"',
    '  SLUG="$(printf \'%s\' "$app" | jq -r \'.outputSlug\')"',
    '  INPUT_FILE="$(printf \'%s\' "$app" | jq -r \'.inputFileName\')"',
    '  VERSION="$(printf \'%s\' "$app" | jq -r \'.version\')"',
    '  OPTIONS_FILE="$(printf \'%s\' "$app" | jq -r \'.optionsFile // empty\')"',
    '',
    '  SRC_APK="$INPUT_DIR/$INPUT_FILE"',
    ...(config.mergeSplitBundles
      ? [
          '  if [ "$SPLIT_MERGE_ENABLED" = "true" ]; then',
          '    if [ -f "$SRC_APK" ]; then',
          '      case "$SRC_APK" in',
          '        *.apkm|*.xapk|*.apks|*.APKM|*.XAPK|*.APKS)',
          '          MERGED_APK="$WORK_DIR/${SLUG}-merged.apk"',
          '          echo "Found split bundle $SRC_APK; merging before patching..."',
          '          merge_split_bundle "$SRC_APK" "$SLUG" "$MERGED_APK"',
          '          SRC_APK="$MERGED_APK"',
          '          ;;',
          '      esac',
          '    else',
          '      BASE_NAME="${INPUT_FILE%.*}"',
          '      for ext in apkm xapk apks; do',
          '        CANDIDATE="$INPUT_DIR/${BASE_NAME}.${ext}"',
          '        if [ -f "$CANDIDATE" ]; then',
          '          SRC_APK="$WORK_DIR/${SLUG}-merged.apk"',
          '          echo "Found split bundle $CANDIDATE; merging before patching..."',
          '          merge_split_bundle "$CANDIDATE" "$SLUG" "$SRC_APK"',
          '          break',
          '        fi',
          '      done',
          '    fi',
          '  fi',
        ]
      : []),
    '  if [ ! -f "$SRC_APK" ]; then',
    '    echo "Skipping $NAME: $INPUT_DIR/$INPUT_FILE not found."',
    '    continue',
    '  fi',
    '',
    '  VERSION_SUFFIX=""',
    '  if [ "$VERSION" != "auto" ] && [ -n "$VERSION" ]; then',
    '    VERSION_SUFFIX="-${VERSION}"',
    '  fi',
    '  OUT_APK="$OUT_DIR/${SLUG}${VERSION_SUFFIX}-${PATCHES_TAG#v}.apk"',
    '',
    '  CMD=(java -jar "$CLI_JAR" patch -p "$PATCHES_MPP" -o "$OUT_APK" --temporary-files-path "$WORK_DIR/tmp-${SLUG}")',
    '',
    '  if [ -n "$OPTIONS_FILE" ] && [ -f "$OPTIONS_FILE" ]; then',
    '    CMD+=(--options-file "$OPTIONS_FILE")',
    '  fi',
    '',
    '  while IFS= read -r patch_name; do',
    '    [ -n "$patch_name" ] && CMD+=(-e "$patch_name")',
    '  done < <(printf \'%s\' "$app" | jq -r \'.enablePatches[]?\')',
    '',
    '  while IFS= read -r patch_name; do',
    '    [ -n "$patch_name" ] && CMD+=(-d "$patch_name")',
    '  done < <(printf \'%s\' "$app" | jq -r \'.disablePatches[]?\')',
    '',
  );

  if (config.signingMode === 'secrets') {
    lines.push(
      '  if [ -n "${KEYSTORE_PATH:-}" ] && [ -f "$KEYSTORE_PATH" ]; then',
      '    CMD+=(--keystore "$KEYSTORE_PATH" --keystore-password "$KEYSTORE_PASSWORD" --keystore-entry-alias "$KEY_ALIAS" --keystore-entry-password "$KEY_PASSWORD")',
      '  else',
      '    echo "Error: KEYSTORE_PATH is not configured." >&2',
      '    exit 1',
      '  fi',
    );
  } else {
    lines.push(
      '  # Ephemeral signing mode: Morphe creates a temporary keystore in the runner.',
      '  # Updates from future runs will have a different signature.',
    );
  }

  lines.push(
    '',
    '  CMD+=("$SRC_APK")',
    '  echo "Patching $NAME -> $OUT_APK"',
    '  "${CMD[@]}"',
    'done',
    '',
    'if [ -z "$(find "$OUT_DIR" -maxdepth 1 -name \'*.apk\' -print -quit)" ]; then',
    '  echo "No APKs were produced. Check that source APK files exist in $INPUT_DIR." >&2',
    '  exit 1',
    'fi',
    '',
    'echo "Generating SHA-256 checksums..."',
    '(cd "$OUT_DIR" && sha256sum *.apk > SHA256SUMS.txt)',
    'ls -lh "$OUT_DIR"',
    '',
  );

  return lines.join('\n');
}

function buildWorkflowYaml(config: WorkflowConfig): string {
  const lines: string[] = [
    'name: Morphe Auto Patch',
    '',
    'on:',
    '  workflow_dispatch:',
    '    inputs:',
    '      force_rebuild:',
    '        description: "Rebuild even if the patch release tag already exists"',
    '        type: boolean',
    '        default: false',
  ];

  if (config.apkSource === 'workflow-input') {
    lines.push(
      '      apk_url:',
      `        description: "Direct temporary download URL for the unpatched APK${config.mergeSplitBundles ? ' or split bundle (.apkm/.xapk/.apks)' : ''}"`,
      '        type: string',
      '        required: true',
      '      input_filename:',
      `        description: "Filename matching config/apps.json (e.g. ${config.apps[0]?.inputFileName ?? 'youtube.apk'}${config.mergeSplitBundles ? ' or youtube.apkm' : ''})"`,
      '        type: string',
      `        default: "${config.apps[0]?.inputFileName ?? 'youtube.apk'}"`,
    );
  }

  if (config.scheduleEnabled && config.scheduleCron.trim()) {
    lines.push(
      '  schedule:',
      `    - cron: '${config.scheduleCron.trim()}'`,
    );
  }

  if (config.triggerOnPush) {
    lines.push(
      '  push:',
      '    paths:',
      '      - "config/**"',
      '      - "scripts/patch.sh"',
      '      - ".github/workflows/patch.yml"',
    );
  }

  lines.push(
    '',
    'permissions:',
    '  contents: write',
    '',
    'concurrency:',
    '  group: morphe-auto-patch',
    '  cancel-in-progress: false',
    '',
    'jobs:',
    '  patch:',
    `    runs-on: ${config.apkSource === 'local-dir' ? 'self-hosted' : 'ubuntu-latest'}`,
    '    steps:',
    '      - name: Checkout repository',
    '        uses: actions/checkout@v4',
    '',
    '      - name: Set up Java',
    '        uses: actions/setup-java@v4',
    '        with:',
    '          distribution: temurin',
    `          java-version: '${config.javaVersion}'`,
    '',
  );

  if (config.skipIfUnchanged) {
    lines.push(
      '      - name: Check latest Morphe patches release',
      '        id: check',
      '        env:',
      '          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
      '          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
      '          CHECK_ONLY: "true"',
      '        run: |',
      '          chmod +x scripts/patch.sh',
      '          ./scripts/patch.sh',
      '          TAG="$(grep \'^release_tag=\' "$GITHUB_OUTPUT" | tail -n 1 | cut -d= -f2-)"',
      '          if [ -z "$TAG" ]; then',
      '            TAG="patches-$(jq -r \'.patchChannel\' config/apps.json)"',
      '          fi',
      '          if [ "${{ inputs.force_rebuild }}" = "true" ]; then',
      '            echo "should_build=true" >> "$GITHUB_OUTPUT"',
      '          elif gh release view "$TAG" >/dev/null 2>&1; then',
      '            echo "Release $TAG already exists; skipping rebuild."',
      '            echo "should_build=false" >> "$GITHUB_OUTPUT"',
      '          else',
      '            echo "should_build=true" >> "$GITHUB_OUTPUT"',
      '          fi',
      '',
    );
  }

  const buildCondition = config.skipIfUnchanged ? "    if: steps.check.outputs.should_build == 'true'\n" : '';

  if (config.apkSource === 'private-release') {
    lines.push(
      '      - name: Download source APKs from private release',
      ...(buildCondition ? [buildCondition.trimEnd()] : []),
      '        env:',
      '          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
      '        run: |',
      '          mkdir -p input',
      config.mergeSplitBundles
        ? '          gh release download apks-source --dir input --pattern "*.apk" --pattern "*.apkm" --pattern "*.xapk" --pattern "*.apks" --clobber'
        : '          gh release download apks-source --dir input --pattern "*.apk" --clobber',
      '          ls -lh input',
      '',
    );
  } else if (config.apkSource === 'workflow-input') {
    lines.push(
      '      - name: Download supplied source APK',
      ...(buildCondition ? [buildCondition.trimEnd()] : []),
      '        env:',
      '          APK_URL: ${{ inputs.apk_url }}',
      '          INPUT_FILENAME: ${{ inputs.input_filename }}',
      '        run: |',
      '          mkdir -p input',
      '          curl -fsSL -o "input/${INPUT_FILENAME}" "${APK_URL}"',
      '          ls -lh input',
      '',
    );
  } else {
    lines.push(
      '      - name: Verify local source APKs',
      ...(buildCondition ? [buildCondition.trimEnd()] : []),
      '        run: |',
      '          mkdir -p input',
      '          ls -lh input',
      '',
    );
  }

  if (config.signingMode === 'secrets') {
    lines.push(
      '      - name: Decode signing keystore',
      ...(buildCondition ? [buildCondition.trimEnd()] : []),
      '        env:',
      '          SIGNING_KEY_BASE64: ${{ secrets.SIGNING_KEY_BASE64 }}',
      '        run: |',
      '          if [ -z "$SIGNING_KEY_BASE64" ]; then',
      '            echo "Error: SIGNING_KEY_BASE64 secret is missing." >&2',
      '            exit 1',
      '          fi',
      '          printf \'%s\' "$SIGNING_KEY_BASE64" | base64 --decode > "${RUNNER_TEMP}/release.keystore"',
      '          echo "KEYSTORE_PATH=${RUNNER_TEMP}/release.keystore" >> "$GITHUB_ENV"',
      '',
    );
  }

  lines.push(
    '      - name: Run Morphe patch script',
    '        id: build',
    ...(buildCondition ? [buildCondition.trimEnd()] : []),
    '        env:',
    '          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
  );

  if (config.signingMode === 'secrets') {
    lines.push(
      '          KEYSTORE_PASSWORD: ${{ secrets.KEYSTORE_PASSWORD }}',
      '          KEY_ALIAS: ${{ secrets.KEY_ALIAS }}',
      '          KEY_PASSWORD: ${{ secrets.KEY_PASSWORD }}',
    );
  }

  lines.push(
    '        run: |',
    '          chmod +x scripts/patch.sh',
    '          ./scripts/patch.sh',
    '',
  );

  if (config.signingMode === 'secrets') {
    lines.push(
      '      - name: Remove temporary keystore',
      '        if: always()',
      '        run: rm -f "${RUNNER_TEMP}/release.keystore"',
      '',
    );
  }

  const releaseTagExpr = config.skipIfUnchanged
    ? '${{ steps.check.outputs.release_tag }}'
    : 'patches-${{ steps.build.outputs.patches_tag }}';

  lines.push(
    '      - name: Publish GitHub Release',
    ...(buildCondition ? [buildCondition.trimEnd()] : []),
    '        uses: softprops/action-gh-release@v2',
    '        with:',
    `          tag_name: ${releaseTagExpr}`,
    `          name: Morphe Patched Build (${releaseTagExpr})`,
    '          body: |',
    '            Automated build using `${{ steps.build.outputs.cli_tag }}` and `${{ steps.build.outputs.patches_tag }}`.',
    '            Verify checksums with `sha256sum -c SHA256SUMS.txt`.',
    '          files: |',
    '            dist/*.apk',
    '            dist/SHA256SUMS.txt',
    '          make_latest: true',
    '        env:',
    '          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
    '',
  );

  if (config.keepReleases > 0) {
    lines.push(
      '      - name: Prune old releases',
      ...(buildCondition ? [buildCondition.trimEnd()] : []),
      '        env:',
      '          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
      `          KEEP: "${config.keepReleases}"`,
      '        run: |',
      '          gh release list --limit 100 --json tagName,createdAt \\',
      '            | jq -r \'[.[] | select(.tagName != "apks-source")] | sort_by(.createdAt) | reverse | .[(env.KEEP | tonumber):] | .[].tagName\' \\',
      '            | while IFS= read -r old_tag; do',
      '                [ -n "$old_tag" ] && gh release delete "$old_tag" --yes --cleanup-tag',
      '              done',
      '',
    );
  }

  if (config.webhookNotification) {
    lines.push(
      '      - name: Notify webhook',
      '        if: success() && env.WEBHOOK_URL != \'\'',
      '        env:',
      '          WEBHOOK_URL: ${{ secrets.WEBHOOK_URL }}',
      `          RELEASE_TAG: ${releaseTagExpr}`,
      '        run: |',
      '          jq -n --arg content "Morphe build published: ${RELEASE_TAG} (${{ github.server_url }}/${{ github.repository }}/releases/tag/${RELEASE_TAG})" \'{content: $content}\' \\',
      '            | curl -fsSL -H "Content-Type: application/json" -d @- "$WEBHOOK_URL"',
      '',
    );
  }

  return lines.join('\n');
}

function buildObtainiumJson(config: WorkflowConfig): string {
  const owner = config.repoOwner.trim() || 'your-username';
  const repo = config.repoName.trim() || 'morphe-auto-patch';
  const enabledApps = config.apps.filter((a) => a.enabled);
  const apps = (enabledApps.length > 0 ? enabledApps : config.apps.slice(0, 1)).map((app: TargetApp) => ({
    id: app.packageName,
    url: `https://github.com/${owner}/${repo}`,
    author: owner,
    name: `${app.name} (Morphe)`,
    preferredApkIndex: 0,
    additionalSettings: JSON.stringify({
      includePrereleases: false,
      fallbackToOlderReleases: true,
      apkFilterRegEx: `${app.outputSlug}.*\\.apk$`,
      autoApkFilterByArch: false,
      githubCreds: config.repoPrivate ? 'ADD_PERSONAL_ACCESS_TOKEN_IN_OBTAINIUM' : '',
    }),
  }));
  return JSON.stringify({ apps }, null, 2);
}

function buildGitignore(): string {
  return [
    '# Never commit source APKs, split bundles, patched outputs, or signing keys',
    'input/*.apk',
    'input/*.apkm',
    'input/*.xapk',
    'input/*.apks',
    'dist/',
    'work/',
    '*.keystore',
    '*.jks',
    '.env',
    '.DS_Store',
    '',
  ].join('\n');
}

function buildReadme(config: WorkflowConfig): string {
  const owner = config.repoOwner.trim() || 'your-username';
  const repo = config.repoName.trim() || 'morphe-auto-patch';
  const enabledApps = config.apps.filter((a) => a.enabled);

  const secretRows: string[] = [];
  if (config.signingMode === 'secrets') {
    secretRows.push(
      '| `SIGNING_KEY_BASE64` | Base64-encoded contents of your `.keystore` file |',
      '| `KEYSTORE_PASSWORD` | Password protecting the keystore |',
      `| \`KEY_ALIAS\` | Key alias (e.g. \`${config.keystoreAlias}\`) |`,
      '| `KEY_PASSWORD` | Password for the key entry |',
    );
  }
  if (config.webhookNotification) {
    secretRows.push('| `WEBHOOK_URL` | Discord/compatible webhook URL for release alerts |');
  }

  const appsList = enabledApps.length
    ? enabledApps.map((a) => `- **${a.name}** (\`${a.packageName}\`) → expects \`input/${a.inputFileName}\``).join('\n')
    : '- No apps currently enabled in `config/apps.json`.';

  const apkInstruction =
    config.apkSource === 'private-release'
      ? `Upload your unpatched APK${config.mergeSplitBundles ? ' or split bundle (.apkm / .xapk / .apks)' : ''}(s) as assets on a release tagged \`apks-source\` in \`${owner}/${repo}\`.`
      : config.apkSource === 'workflow-input'
        ? `Run the workflow manually from the Actions tab and provide a temporary direct APK${config.mergeSplitBundles ? ' or split bundle' : ''} URL.`
        : `Place your unpatched APK${config.mergeSplitBundles ? ' or split bundle (.apkm / .xapk / .apks)' : ''}(s) inside the \`input/\` folder on your self-hosted runner.`;

  return [
    `# ${repo}`,
    '',
    'Automated GitHub Actions repository that fetches the latest **Morphe Desktop CLI** (`morphe-desktop-*-all.jar`) and **Morphe Patches** (`patches-*.mpp`), patches your configured Android apps, signs them, and publishes GitHub Releases with SHA-256 checksums.',
    '',
    '> **Keep this repository private** if you store or release patched proprietary apps. Never commit copyrighted APKs or keystores to Git.',
    '',
    '## Enabled Apps',
    '',
    appsList,
    '',
    '## Quick Setup',
    '',
    `1. Create a **${config.repoPrivate ? 'private' : 'public'}** GitHub repository at \`https://github.com/${owner}/${repo}\`.`,
    '2. Push all files from this folder to `main`.',
    '3. Go to **Settings → Actions → General → Workflow permissions** and select **Read and write permissions**.',
    ...(secretRows.length
      ? [
          '4. Add the following repository secrets under **Settings → Secrets and variables → Actions**:',
          '',
          '| Secret | Purpose |',
          '| --- | --- |',
          ...secretRows,
          '',
          `5. ${apkInstruction}`,
          '6. Open the **Actions** tab and run **Morphe Auto Patch**.',
        ]
      : [
          `4. ${apkInstruction}`,
          '5. Open the **Actions** tab and run **Morphe Auto Patch**.',
        ]),
    '',
    '## Generate a Persistent Signing Keystore',
    '',
    '```bash',
    `keytool -genkeypair -v -keystore release.keystore -alias ${config.keystoreAlias} -keyalg RSA -keysize 2048 -validity 10000`,
    '```',
    '',
    'Encode it to Base64:',
    '',
    '```bash',
    '# Linux',
    'base64 -w 0 release.keystore',
    '# macOS',
    'base64 -i release.keystore | tr -d \'\\n\'',
    '```',
    '',
    ...(config.generateObtainium
      ? [
          '## Updates on Android (Obtainium)',
          '',
          'Import `obtainium.json` into Obtainium to track your GitHub Releases. If the repository is private, add a fine-grained GitHub Personal Access Token (Contents: Read-only) in Obtainium settings.',
          '',
        ]
      : []),
    '## Customize Patch Options',
    '',
    '```bash',
    'java -jar morphe-desktop-all.jar options-create -p patches.mpp -o config/options/youtube.json -f com.google.android.youtube',
    '```',
    '',
  ].join('\n');
}

export function generateRepositoryFiles(config: WorkflowConfig): GeneratedFile[] {
  const files: GeneratedFile[] = [
    {
      path: '.github/workflows/patch.yml',
      label: 'patch.yml',
      language: 'yaml',
      content: buildWorkflowYaml(config),
      description: 'GitHub Actions workflow that runs on schedule, push, or manual trigger.',
    },
    {
      path: 'scripts/patch.sh',
      label: 'patch.sh',
      language: 'bash',
      content: buildPatchScript(config),
      description: 'Downloads Morphe CLI + .mpp bundle and patches each enabled app.',
      executable: true,
    },
    {
      path: 'config/apps.json',
      label: 'apps.json',
      language: 'json',
      content: buildAppsJson(config),
      description: 'App package IDs, output slugs, version pinning, and patch overrides.',
    },
  ];

  if (config.generateOptionsTemplate) {
    files.push({
      path: 'config/options.example.json',
      label: 'options.example.json',
      language: 'json',
      content: buildOptionsExample(config),
      description: 'Starter template for per-app Morphe patch option files.',
    });
  }

  if (config.generateObtainium) {
    files.push({
      path: 'obtainium.json',
      label: 'obtainium.json',
      language: 'json',
      content: buildObtainiumJson(config),
      description: 'Importable Obtainium source list pointing to your repo releases.',
    });
  }

  files.push(
    {
      path: '.gitignore',
      label: '.gitignore',
      language: 'text',
      content: buildGitignore(),
      description: 'Prevents accidental commits of APKs, build outputs, and keystores.',
    },
    {
      path: 'README.md',
      label: 'README.md',
      language: 'markdown',
      content: buildReadme(config),
      description: 'Setup instructions, secret checklist, and signing guide.',
    },
  );

  return files;
}

export interface SecretSpec {
  name: string;
  required: boolean;
  purpose: string;
  example: string;
}

export function getRequiredSecrets(config: WorkflowConfig): SecretSpec[] {
  const secrets: SecretSpec[] = [];
  if (config.signingMode === 'secrets') {
    secrets.push(
      {
        name: 'SIGNING_KEY_BASE64',
        required: true,
        purpose: 'Base64-encoded contents of your Android signing keystore (.keystore / .jks).',
        example: 'MIIJzgIBAzCC...',
      },
      {
        name: 'KEYSTORE_PASSWORD',
        required: true,
        purpose: 'Password protecting the keystore file.',
        example: 'YourStrongStorePassword',
      },
      {
        name: 'KEY_ALIAS',
        required: true,
        purpose: 'Alias name used when generating the keystore.',
        example: config.keystoreAlias || 'morphe',
      },
      {
        name: 'KEY_PASSWORD',
        required: true,
        purpose: 'Password for the key entry alias inside the keystore.',
        example: 'YourStrongKeyPassword',
      },
    );
  }
  if (config.webhookNotification) {
    secrets.push({
      name: 'WEBHOOK_URL',
      required: false,
      purpose: 'Webhook endpoint notified after a patched release is published.',
      example: 'https://discord.com/api/webhooks/...',
    });
  }
  return secrets;
}
