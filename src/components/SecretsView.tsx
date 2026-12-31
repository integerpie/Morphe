import { useState } from 'react';
import { Check, Copy, ShieldAlert } from 'lucide-react';
import { WorkflowConfig } from '../types';
import { getRequiredSecrets } from '../generators';

interface SecretsViewProps {
  config: WorkflowConfig;
}

export function SecretsView({ config }: SecretsViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const secrets = getRequiredSecrets(config);
  const sampleApp = config.apps.find((a) => a.enabled) ?? config.apps[0];

  const commands = [
    {
      id: 'versions',
      label: 'List supported app versions',
      cmd: 'java -jar morphe-desktop-all.jar list-versions -p patches.mpp',
    },
    {
      id: 'patches',
      label: 'List all available patches in the bundle',
      cmd: 'java -jar morphe-desktop-all.jar list-patches -p patches.mpp',
    },
    {
      id: 'options',
      label: `Generate options.json for ${sampleApp?.name ?? 'YouTube'}`,
      cmd: `java -jar morphe-desktop-all.jar options-create -p patches.mpp -o config/options/${sampleApp?.id ?? 'youtube'}.json -f ${sampleApp?.packageName ?? 'com.google.android.youtube'}`,
    },
    {
      id: 'patch',
      label: 'Test patching locally before pushing',
      cmd: `java -jar morphe-desktop-all.jar patch -p patches.mpp -o dist/${sampleApp?.outputSlug ?? 'app'}.apk --keystore release.keystore input/${sampleApp?.inputFileName ?? 'app.apk'}`,
    },
    ...(config.mergeSplitBundles
      ? [
          {
            id: 'merge',
            label: 'Merge a split bundle (.apkm / .xapk / .apks) with APKEditor',
            cmd: `java -jar APKEditor.jar m -i input/${(sampleApp?.inputFileName ?? 'app.apk').replace(/\.[^.]+$/, '')}.apkm -o work/${sampleApp?.outputSlug ?? 'app'}-merged.apk`,
          },
        ]
      : []),
  ];

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    }
  }

  return (
    <div className="max-w-4xl space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Secrets and CLI reference</h1>
        <p className="text-sm text-slate-600 mt-1">
          Required GitHub Actions secrets for your current configuration and verified Morphe Desktop CLI commands.
        </p>
      </div>

      {/* Secrets table */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">GitHub repository secrets</h2>
        {secrets.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
            No custom secrets are required for your current configuration (ephemeral signing with webhook alerts disabled).
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Secret name</th>
                  <th className="py-3 px-4">Requirement</th>
                  <th className="py-3 px-4">Purpose</th>
                  <th className="py-3 px-4 text-right">Copy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {secrets.map((secret) => (
                  <tr key={secret.name} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                      {secret.name}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {secret.required ? (
                        <span className="text-slate-900 font-medium">Required</span>
                      ) : (
                        <span className="text-slate-500">Optional</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 leading-relaxed">{secret.purpose}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleCopy(secret.name, secret.name)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                      >
                        {copiedId === secret.name ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedId === secret.name ? 'Copied' : 'Name'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* CLI commands */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Morphe Desktop CLI commands</h2>
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {commands.map((item) => (
            <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-slate-700 mb-1">{item.label}</p>
                <code className="block font-mono text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 overflow-x-auto whitespace-nowrap">
                  {item.cmd}
                </code>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(item.id, item.cmd)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 sm:mt-5"
              >
                {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === item.id ? 'Copied' : 'Copy'}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Important note */}
      <section className="flex items-start gap-3 p-5 rounded-xl bg-white border border-slate-200">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-sm text-slate-700 leading-relaxed space-y-1.5">
          <p className="font-semibold text-slate-900">Keep source APKs and signing keys private</p>
          <p className="text-xs text-slate-600">
            GitHub Actions automatically provides <code className="font-mono text-slate-800">GITHUB_TOKEN</code> for downloading official Morphe releases and publishing your own release assets. Avoid hosting copyrighted third-party APKs publicly or committing <code className="font-mono text-slate-800">.keystore</code> files into Git history.
          </p>
        </div>
      </section>
    </div>
  );
}
