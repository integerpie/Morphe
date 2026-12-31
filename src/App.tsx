import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { ActiveView, DEFAULT_CONFIG, WorkflowConfig } from './types';
import { generateRepositoryFiles } from './generators';
import { downloadRepoZip } from './utils/zip';
import { ConfigPanel } from './components/ConfigPanel';
import { CodeViewer } from './components/CodeViewer';
import { FilesView } from './components/FilesView';
import { SetupGuideView } from './components/SetupGuideView';
import { SecretsView } from './components/SecretsView';

const CONFIG_STORAGE_KEY = 'morpheflow-config-v1';

const NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: 'builder', label: 'Builder' },
  { id: 'files', label: 'Repository Files' },
  { id: 'guide', label: 'Setup Guide' },
  { id: 'secrets', label: 'Secrets & CLI' },
];

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('builder');
  const [config, setConfig] = useState<WorkflowConfig>(() => {
    try {
      const saved = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<WorkflowConfig>;
        return {
          ...DEFAULT_CONFIG,
          ...parsed,
          apps: Array.isArray(parsed.apps) && parsed.apps.length > 0 ? parsed.apps : DEFAULT_CONFIG.apps,
        };
      }
    } catch {
      // Fallback to default config
    }
    return DEFAULT_CONFIG;
  });

  const [selectedFilePath, setSelectedFilePath] = useState<string>('.github/workflows/patch.yml');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage errors
    }
  }, [config]);

  const files = useMemo(() => generateRepositoryFiles(config), [config]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedFilePath) ?? files[0],
    [files, selectedFilePath],
  );

  async function handleDownloadZip() {
    try {
      await downloadRepoZip(config.repoName, files);
      setExportStatus('Archive downloaded');
      window.setTimeout(() => setExportStatus(null), 2200);
    } catch {
      setExportStatus('Export failed');
      window.setTimeout(() => setExportStatus(null), 2500);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f9fb] text-slate-900 flex flex-col">
      {/* Strictly 3-zone top bar */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#builder"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('builder');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            MorpheFlow
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'text-slate-900 border-blue-600'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <Download className="w-3.5 h-3.5" />
            {exportStatus ?? 'Download Repo .zip'}
          </button>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-slate-100 px-4 overflow-x-auto">
          <div className="flex items-center gap-5 h-11 text-xs font-medium">
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-2 whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'text-slate-900 border-blue-600'
                      : 'text-slate-600 border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeView === 'builder' && (
          <div className="space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
              <div className="max-w-2xl">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                  Build an automated Morphe patching repository
                </h1>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Yes — GitHub Actions can pull the latest Morphe Desktop CLI and patch bundle, patch your apps, sign them, and publish releases automatically. Configure your options below and export the complete repository.
                </p>
              </div>
              <div className="text-xs text-slate-500 flex items-center flex-wrap gap-2 shrink-0">
                <span className="font-mono text-slate-700">{config.cliRepo}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-700">{config.patchesRepo}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{files.length} generated files</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5">
                <ConfigPanel config={config} onChange={setConfig} />
              </div>

              <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
                    {files.map((file) => {
                      const active = activeFile.path === file.path;
                      return (
                        <button
                          key={file.path}
                          type="button"
                          onClick={() => setSelectedFilePath(file.path)}
                          className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {file.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <CodeViewer file={activeFile} maxHeightClass="max-h-[70vh]" />

                <p className="text-xs text-slate-500 flex items-center justify-between gap-4 px-1">
                  <span>{activeFile.description}</span>
                  <button
                    type="button"
                    onClick={() => setActiveView('guide')}
                    className="text-blue-600 hover:text-blue-700 font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open setup checklist
                  </button>
                </p>
              </div>
            </div>
          </div>
        )}

        {activeView === 'files' && (
          <FilesView repoName={config.repoName} files={files} onDownloadZip={handleDownloadZip} />
        )}

        {activeView === 'guide' && <SetupGuideView config={config} />}

        {activeView === 'secrets' && <SecretsView config={config} />}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>MorpheFlow · Generates GitHub Actions workflows for Morphe Desktop CLI</span>
          <span>Changes are saved locally in your browser</span>
        </div>
      </footer>
    </div>
  );
}
