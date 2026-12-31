# Morphe Auto-Patch Setup

This repository includes `.github/workflows/patch.yml`, `scripts/patch.sh`, and `config/apps.json` ready to run on GitHub Actions.

1. Keep this GitHub repository **private**.
2. Go to **Settings → Actions → General → Workflow permissions** and select **Read and write permissions**.
3. Generate a persistent Android signing keystore on your computer (do **not** commit it):
   ```bash
   keytool -genkeypair -v -keystore release.keystore -alias morphe -keyalg RSA -keysize 2048 -validity 10000
   ```
4. Encode it to a single line of Base64:
   - Linux: `base64 -w 0 release.keystore`
   - macOS: `base64 -i release.keystore | tr -d '\n'`
   - Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes('release.keystore')) | Set-Clipboard`
5. Add these four repository secrets under **Settings → Secrets and variables → Actions**:
   - `SIGNING_KEY_BASE64`
   - `KEYSTORE_PASSWORD`
   - `KEY_ALIAS` (`morphe`)
   - `KEY_PASSWORD`
6. Create a pre-release tagged **`apks-source`** and upload your clean app files named to match `config/apps.json` (`.apk`, `.apkm`, `.xapk`, or `.apks` are all supported—all splits are merged automatically by default).
7. Open the **Actions** tab, select **Morphe Auto Patch**, and click **Run workflow**.
