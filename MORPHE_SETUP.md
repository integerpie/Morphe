# Morphe Auto-Patch for Duolingo (GitHub Only)

Official `MorpheApp/morphe-patches` does not include Duolingo (`com.duolingo`), so this repo is pre-configured to use the community **`hxreborn/morphe-patches`** bundle for Duolingo (with **`hyzor/hyzor-morphe-patches`** also selectable in the dropdown).

## One-time setup

1. Keep this GitHub repository **private**.
2. Go to **Settings → Actions → General → Workflow permissions** and select **Read and write permissions**.
3. On your computer, create a signing keystore (do **not** commit it):
   ```bash
   keytool -genkeypair -v -keystore release.keystore -alias morphe -keyalg RSA -keysize 2048 -validity 10000
   ```
4. Convert it to a single-line Base64 string:
   - Linux: `base64 -w 0 release.keystore`
   - macOS: `base64 -i release.keystore | tr -d '\n'`
   - Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes('release.keystore')) | Set-Clipboard`
5. Go to **Settings → Secrets and variables → Actions** and add these four secrets:
   - `SIGNING_KEY_BASE64`
   - `KEYSTORE_PASSWORD`
   - `KEY_ALIAS` (`morphe`)
   - `KEY_PASSWORD`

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
