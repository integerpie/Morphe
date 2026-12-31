# Morphe Auto-Patch for Duolingo (GitHub Only)

Official `MorpheApp/morphe-patches` does not include Duolingo (`com.duolingo`), so this repo is pre-configured to use the community **`hxreborn/morphe-patches`** bundle for Duolingo (with **`hyzor/hyzor-morphe-patches`** also selectable in the dropdown).

## One-time setup

1. Keep this GitHub repository **private**.
2. Go to **Settings → Actions → General → Workflow permissions** and select **Read and write permissions**.
3. **Signing key (automatic & fixed):** On the first run, the workflow automatically creates one fixed signing key and saves it in GitHub Actions cache (reused on every build so future updates install right over the old app—no setup required). Keep this repository **private**. For a permanent backup that never expires even if the workflow sits idle for 7+ days, you can optionally add `SIGNING_KEY_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and `KEY_PASSWORD` under **Settings → Secrets and variables → Actions**.

## Add your Duolingo file (`.apk`, `.apkm`, `.xapk`, or `.apks`)

- Go to **Releases → Draft a new release**.
- Set the tag to **`apks-source`**.
- Attach your clean Duolingo file named **`duolingo.apk`**, **`duolingo.apkm`**, **`duolingo.xapk`**, or **`duolingo.apks`**.
- Click **Publish release**.

*(Or leave `apks-source` for later and paste a direct download link in `apk_url` when running the workflow.)*

## Run it on GitHub

Open **Actions → Morphe Auto Patch → Run workflow**:

- **app_target**: `duolingo` (default), `all_enabled`, `youtube`, `youtube-music`, or `reddit`
- **patches_repo**: `auto` (`hxreborn/morphe-patches` for Duolingo), `hxreborn/morphe-patches`, `hyzor/hyzor-morphe-patches`, or `MorpheApp/morphe-patches`
- **split_mode**: `all` (default, works on any phone), `smaller_arm64_en`, or `smaller_arm64_all_langs`
- **apk_url** / **apk_filename**: optional direct link if you didn't upload to `apks-source`
- **force_rebuild**: rebuild even if the release tag already exists

Finished patched APKs appear under **Releases**. Because server-side Duolingo features cannot be changed client-side, patches apply local modifications only, and you will need to uninstall stock Duolingo the first time you install your self-signed APK.
