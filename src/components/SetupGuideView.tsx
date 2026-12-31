import { useEffect, useState, type ReactNode } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { WorkflowConfig } from '../types';
import { getRequiredSecrets } from '../generators';

interface SetupGuideViewProps {
  config: WorkflowConfig;
}

type OsTab = 'linux' | 'macos' | 'windows';

const STORAGE_KEY = 'morpheflow-setup-progress-v1';

function CopySnippet({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      const area = document.createElement('textarea');
      area.value = code;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  }

  return (
    <div className="relative mt-2.5 bg-slate-900 text-slate-100 rounded-lg border border-slate-800 overflow-hidden">
      <div className="overflow-x-auto p-3.5 pr-20">
        <pre className="text-xs font-mono leading-5 m-0 whitespace-pre text-emerald-200">{code}</pre>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors cursor-pointer"
      >
        {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

export function SetupGuideView({ config }: SetupGuideViewProps) {
  const [osTab, setOsTab] = useState<OsTab>('linux');
  const [doneSteps, setDoneSteps] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(doneSteps));
    } catch {
      // Ignore storage errors
    }
  }, [doneSteps]);

  const owner = config.repoOwner.trim() || 'your-username';
  const repo = config.repoName.trim() || 'morphe-auto-patch';
  const alias = config.keystoreAlias.trim() || 'morphe';
  const secrets = getRequiredSecrets(config);

  const base64Cmd =
    osTab === 'linux'
      ? 'base64 -w 0 release.keystore'
      : osTab === 'macos'
        ? "base64 -i release.keystore | tr -d '\\n'"
        : "[Convert]::ToBase64String([IO.File]::ReadAllBytes('release.keystore')) | Set-Clipboard";

  const pushCmd = [
    `cd ${repo}`,
    'git init -b main',
    'chmod +x scripts/patch.sh',
    'git add .',
    'git commit -m "Initial Morphe auto-patch workflow"',
    `git remote add origin https://github.com/${owner}/${repo}.git`,
    'git push -u origin main',
  ].join('\n');

  const keytoolCmd = `keytool -genkeypair -v -keystore release.keystore -alias ${alias} -keyalg RSA -keysize 2048 -validity 10000`;

  const steps: {
    id: string;
    title: string;
    summary: string;
    extra?: ReactNode;
  }[] = [
    {
      id: 'create-repo',
      title: `Create a ${config.repoPrivate ? 'private' : 'public'} GitHub repository`,
      summary: `Go to GitHub and create a new empty repository named ${owner}/${repo}. Keep it private if you store or release patched proprietary APKs.`,
    },
    {
      id: 'push-files',
      title: 'Extract the downloaded archive and push to main',
      summary: 'Download the ZIP from the header button, unzip it locally, and push all files to your repository.',
      extra: <CopySnippet code={pushCmd} />,
    },
    {
      id: 'permissions',
      title: 'Enable GitHub Actions write permissions',
      summary: 'Open Settings → Actions → General → Workflow permissions and choose Read and write permissions so the workflow can create releases and prune old tags.',
    },
  ];

  if (config.signingMode === 'secrets') {
    steps.push(
      {
        id: 'keystore',
        title: 'Generate a persistent Android signing keystore',
        summary: 'Store this file safely outside the repository (it is ignored by .gitignore). Using the same key lets future patched APKs install over older builds without uninstalling.',
        extra: <CopySnippet code={keytoolCmd} />,
      },
      {
        id: 'encode-key',
        title: 'Encode the keystore to Base64',
        summary: 'Copy the single-line output string so you can paste it into the SIGNING_KEY_BASE64 secret.',
        extra: (
          <div className="mt-2.5">
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'linux', label: 'Linux' },
                  { id: 'macos', label: 'macOS' },
                  { id: 'windows', label: 'Windows PowerShell' },
                ] as { id: OsTab; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setOsTab(t.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    osTab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <CopySnippet code={base64Cmd} />
          </div>
        ),
      },
    );
  }

  if (secrets.length > 0) {
    steps.push({
      id: 'secrets',
      title: 'Add GitHub Actions secrets',
      summary: `Under Settings → Secrets and variables → Actions, create: ${secrets.map((s) => s.name).join(', ')}.`,
    });
  }

  if (config.apkSource === 'private-release') {
    const enabledInputs = config.apps.filter((a) => a.enabled).map((a) => a.inputFileName);
    steps.push({
      id: 'source-release',
      title: 'Upload unpatched APKs to a release tagged apks-source',
      summary: `Create a GitHub pre-release with tag apks-source and attach your clean APK files matching config/apps.json (${enabledInputs.length ? enabledInputs.join(', ') : 'enable at least one app'}).`,
    });
  } else if (config.apkSource === 'workflow-input') {
    steps.push({
      id: 'manual-url',
      title: 'Prepare a direct APK URL for manual runs',
      summary: 'When triggering the workflow from the Actions tab, paste a temporary direct download URL and matching filename.',
    });
  } else {
    steps.push({
      id: 'self-hosted',
      title: 'Stage source APKs on your self-hosted runner',
      summary: 'Register a self-hosted GitHub Actions runner and place your unpatched APKs inside the workspace input/ directory.',
    });
  }

  steps.push({
    id: 'run-workflow',
    title: 'Run the first workflow build',
    summary: 'Open the Actions tab, select Morphe Auto Patch, and click Run workflow. Verify the signed APK and SHA256SUMS.txt appear in Releases.',
  });

  if (config.generateObtainium) {
    steps.push({
      id: 'obtainium',
      title: 'Connect Obtainium for automatic phone updates',
      summary: `Import obtainium.json inside Obtainium.${config.repoPrivate ? ' Because this repository is private, add a fine-grained GitHub Personal Access Token (Contents: Read-only) in Obtainium settings.' : ''}`,
    });
  }

  const completedCount = steps.filter((s) => doneSteps[s.id]).length;

  function toggleStep(id: string) {
    setDoneSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Setup checklist</h1>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            {completedCount} of {steps.length} completed · Saved locally in this browser
          </p>
        </div>
        {completedCount > 0 && (
          <button
            type="button"
            onClick={() => setDoneSteps({})}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 bg-white rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset progress
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {steps.map((step, index) => {
          const checked = Boolean(doneSteps[step.id]);
          return (
            <div key={step.id} className="p-5 sm:p-6 flex items-start gap-4">
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggleStep(step.id)}
                className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  checked
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white border-slate-300 hover:border-blue-600'
                }`}
              >
                {checked && <Check className="w-3.5 h-3.5" />}
              </button>

              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  className="text-left cursor-pointer"
                >
                  <h2 className={`text-sm font-semibold ${checked ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                    {index + 1}. {step.title}
                  </h2>
                </button>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">{step.summary}</p>
                {step.extra}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
