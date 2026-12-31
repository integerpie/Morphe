import { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2, AlertTriangle } from 'lucide-react';
import {
  ABI_OPTIONS,
  ApkSourceMode,
  DPI_OPTIONS,
  PatchChannel,
  SCHEDULE_PRESETS,
  SigningMode,
  SplitFilterMode,
  TargetApp,
  WorkflowConfig,
} from '../types';

interface ConfigPanelProps {
  config: WorkflowConfig;
  onChange: (next: WorkflowConfig) => void;
}

export function ConfigPanel({ config, onChange }: ConfigPanelProps) {
  const [expandedAppId, setExpandedAppId] = useState<string | null>(null);
  const [addingCustom, setAddingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPkg, setCustomPkg] = useState('');
  const [customError, setCustomError] = useState('');

  function update<K extends keyof WorkflowConfig>(key: K, value: WorkflowConfig[K]) {
    onChange({ ...config, [key]: value });
  }

  function updateApp(id: string, patch: Partial<TargetApp>) {
    onChange({
      ...config,
      apps: config.apps.map((app) => (app.id === id ? { ...app, ...patch } : app)),
    });
  }

  function removeApp(id: string) {
    onChange({
      ...config,
      apps: config.apps.filter((app) => app.id !== id),
    });
    if (expandedAppId === id) {
      setExpandedAppId(null);
    }
  }

  function handleAddCustomApp() {
    const trimmedName = customName.trim();
    const trimmedPkg = customPkg.trim();
    if (!trimmedName || !trimmedPkg) {
      setCustomError('Enter both an app name and Android package ID.');
      return;
    }
    if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(trimmedPkg)) {
      setCustomError('Use a valid package ID such as com.example.app.');
      return;
    }
    const slug = trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-app';
    const id = `${slug}-${Date.now().toString(36)}`;
    const newApp: TargetApp = {
      id,
      name: trimmedName,
      packageName: trimmedPkg,
      outputSlug: `${slug}-morphe`,
      enabled: true,
      versionMode: 'auto',
      pinnedVersion: '',
      inputFileName: `${slug}.apk`,
      useOptionsFile: false,
      enablePatches: '',
      disablePatches: '',
      custom: true,
    };
    onChange({ ...config, apps: [...config.apps, newApp] });
    setExpandedAppId(id);
    setCustomName('');
    setCustomPkg('');
    setCustomError('');
    setAddingCustom(false);
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
      {/* 1. Repository & Sources */}
      <section className="p-5 sm:p-6 space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-sm font-semibold text-slate-900">01. Repository and sources</h2>
          <span className="text-xs text-slate-500">GitHub Actions</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">GitHub owner</span>
            <input
              type="text"
              value={config.repoOwner}
              onChange={(e) => update('repoOwner', e.target.value)}
              placeholder="your-username"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 font-mono focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Repository name</span>
            <input
              type="text"
              value={config.repoName}
              onChange={(e) => update('repoName', e.target.value)}
              placeholder="morphe-auto-patch"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 font-mono focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">CLI repository</span>
            <input
              type="text"
              value={config.cliRepo}
              onChange={(e) => update('cliRepo', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 font-mono focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Patches repository</span>
            <input
              type="text"
              value={config.patchesRepo}
              onChange={(e) => update('patchesRepo', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 font-mono focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Visibility</span>
            <div className="flex p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => update('repoPrivate', true)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  config.repoPrivate ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Private
              </button>
              <button
                type="button"
                onClick={() => update('repoPrivate', false)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  !config.repoPrivate ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Public
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Patch channel</span>
            <div className="flex p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              {(['stable', 'prerelease'] as PatchChannel[]).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => update('patchChannel', ch)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    config.patchChannel === ch ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ch === 'stable' ? 'Stable' : 'Pre-release'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Java runtime</span>
            <div className="flex p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              {(['21', '17'] as const).map((ver) => (
                <button
                  key={ver}
                  type="button"
                  onClick={() => update('javaVersion', ver)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    config.javaVersion === ver ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  JDK {ver}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Target Apps */}
      <section className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">02. Target apps</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {config.apps.filter((a) => a.enabled).length} of {config.apps.length} enabled
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddingCustom((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add custom app
          </button>
        </div>

        {addingCustom && (
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-700 mb-1">App name</span>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="My App"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-700 mb-1">Package ID</span>
                <input
                  type="text"
                  value={customPkg}
                  onChange={(e) => setCustomPkg(e.target.value)}
                  placeholder="com.example.app"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </label>
            </div>
            {customError && <p className="text-xs text-red-600">{customError}</p>}
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  setAddingCustom(false);
                  setCustomError('');
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddCustomApp}
                className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors cursor-pointer"
              >
                Add app
              </button>
            </div>
          </div>
        )}

        <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
          {config.apps.map((app) => {
            const expanded = expandedAppId === app.id;
            return (
              <div key={app.id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={app.enabled}
                      aria-label={`Toggle ${app.name}`}
                      onClick={() => updateApp(app.id, { enabled: !app.enabled })}
                      className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                        app.enabled ? 'bg-blue-600' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                          app.enabled ? 'translate-x-4.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                    <div className="min-w-0">
                      <p className={`text-sm font-medium truncate ${app.enabled ? 'text-slate-900' : 'text-slate-500'}`}>
                        {app.name}
                      </p>
                      <p className="text-xs font-mono text-slate-500 truncate">{app.packageName}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {app.custom && (
                      <button
                        type="button"
                        onClick={() => removeApp(app.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors cursor-pointer"
                        title={`Remove ${app.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedAppId(expanded ? null : app.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Options
                      {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-3 pt-3 border-t border-slate-100 pl-12 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="block text-xs font-medium text-slate-600 mb-1">Input APK filename</span>
                        <input
                          type="text"
                          value={app.inputFileName}
                          onChange={(e) => updateApp(app.id, { inputFileName: e.target.value })}
                          className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-xs font-medium text-slate-600 mb-1">Output APK slug</span>
                        <input
                          type="text"
                          value={app.outputSlug}
                          onChange={(e) => updateApp(app.id, { outputSlug: e.target.value })}
                          className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="block text-xs font-medium text-slate-600 mb-1">Version policy</span>
                        <select
                          value={app.versionMode}
                          onChange={(e) => updateApp(app.id, { versionMode: e.target.value as 'auto' | 'pinned' })}
                          className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-xs text-slate-900 bg-white focus:outline-none focus:border-blue-600"
                        >
                          <option value="auto">Auto (use uploaded APK)</option>
                          <option value="pinned">Pin version label</option>
                        </select>
                      </div>
                      {app.versionMode === 'pinned' && (
                        <label className="block">
                          <span className="block text-xs font-medium text-slate-600 mb-1">Pinned version</span>
                          <input
                            type="text"
                            value={app.pinnedVersion}
                            onChange={(e) => updateApp(app.id, { pinnedVersion: e.target.value })}
                            placeholder="e.g. 20.14.43"
                            className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                          />
                        </label>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="block text-xs font-medium text-slate-600 mb-1">Enable patches (-e, comma-separated)</span>
                        <input
                          type="text"
                          value={app.enablePatches}
                          onChange={(e) => updateApp(app.id, { enablePatches: e.target.value })}
                          placeholder="Optional"
                          className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-xs font-medium text-slate-600 mb-1">Disable patches (-d, comma-separated)</span>
                        <input
                          type="text"
                          value={app.disablePatches}
                          onChange={(e) => updateApp(app.id, { disablePatches: e.target.value })}
                          placeholder="Optional"
                          className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                        />
                      </label>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={app.useOptionsFile}
                        onChange={(e) => updateApp(app.id, { useOptionsFile: e.target.checked })}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      Pass <code className="font-mono text-[11px] text-slate-900">config/options/{app.id}.json</code> via <code className="font-mono text-[11px]">--options-file</code>
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Schedule & APK source */}
      <section className="p-5 sm:p-6 space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-sm font-semibold text-slate-900">03. Schedule and APK input</h2>
          <span className="text-xs text-slate-500">Triggers</span>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Run schedule</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {SCHEDULE_PRESETS.map((preset) => {
              const active = preset.cron === '' ? !config.scheduleEnabled : config.scheduleEnabled && config.scheduleCron === preset.cron;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    if (preset.cron === '') {
                      update('scheduleEnabled', false);
                    } else {
                      onChange({ ...config, scheduleEnabled: true, scheduleCron: preset.cron });
                    }
                  }}
                  className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap truncate ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          {config.scheduleEnabled && (
            <label className="block mt-3">
              <span className="block text-xs font-medium text-slate-600 mb-1">Cron expression (UTC)</span>
              <input
                type="text"
                value={config.scheduleCron}
                onChange={(e) => update('scheduleCron', e.target.value)}
                className="w-full sm:w-56 h-8 px-2.5 rounded-md border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </label>
          )}
        </div>

        <div className="space-y-2 pt-1">
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={config.triggerOnPush}
              onChange={(e) => update('triggerOnPush', e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            Rebuild when <code className="font-mono text-[11px]">config/</code> or workflow files are pushed
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={config.skipIfUnchanged}
              onChange={(e) => update('skipIfUnchanged', e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            Skip patching if a release for the latest <code className="font-mono text-[11px]">.mpp</code> tag already exists
          </label>
        </div>

        <div className="pt-1">
          <span className="block text-xs font-medium text-slate-700 mb-2">Source APK delivery</span>
          <div className="space-y-2">
            {(
              [
                {
                  id: 'private-release',
                  title: 'Private release tag (apks-source)',
                  desc: 'Upload unpatched APKs once to a dedicated release in your repo; Actions downloads them during each run.',
                },
                {
                  id: 'workflow-input',
                  title: 'Manual workflow URL input',
                  desc: 'Supply a temporary direct APK URL when triggering the workflow manually.',
                },
                {
                  id: 'local-dir',
                  title: 'Self-hosted runner folder',
                  desc: 'Read pre-fetched APKs straight from input/ on your own runner machine.',
                },
              ] as { id: ApkSourceMode; title: string; desc: string }[]
            ).map((option) => (
              <label
                key={option.id}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  config.apkSource === option.id
                    ? 'border-blue-600 bg-blue-50/40'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="apkSource"
                  checked={config.apkSource === option.id}
                  onChange={() => update('apkSource', option.id)}
                  className="mt-0.5 text-blue-600 focus:ring-blue-600"
                />
                <span>
                  <span className="block text-xs font-semibold text-slate-900">{option.title}</span>
                  <span className="block text-xs text-slate-600 mt-0.5 leading-relaxed">{option.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Split APK bundle merging */}
        <div className="pt-4 border-t border-slate-100 space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-slate-900">Split APK bundles (.apkm / .xapk / .apks)</p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Automatically filter split files and merge them with APKEditor before Morphe patches the APK.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.mergeSplitBundles}
              aria-label="Toggle split APK bundle merging"
              onClick={() => update('mergeSplitBundles', !config.mergeSplitBundles)}
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors cursor-pointer mt-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                config.mergeSplitBundles ? 'bg-blue-600' : 'bg-slate-200'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                  config.mergeSplitBundles ? 'translate-x-4.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {config.mergeSplitBundles && (
            <div className="space-y-3.5 pt-1">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">How to pick split files</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                  {(
                    [
                      { id: 'all', label: 'Keep all splits (recommended)' },
                      { id: 'filter', label: 'Smaller APK (advanced)' },
                    ] as { id: SplitFilterMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => update('splitFilterMode', m.id)}
                      className={`py-1.5 px-2.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                        config.splitFilterMode === m.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {config.splitFilterMode === 'all' ? (
                <p className="text-xs text-slate-600 leading-relaxed">
                  No configuration needed. Every split inside your bundle is merged automatically so the patched app works on any Android phone, screen size, or language (the APK file is just a bit larger).
                </p>
              ) : (
                <div className="space-y-3 pt-1">
                  <label className="block">
                    <span className="block text-xs font-medium text-slate-700 mb-1">APKEditor repository</span>
                    <input
                      type="text"
                      value={config.apkEditorRepo}
                      onChange={(e) => update('apkEditorRepo', e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 font-mono focus:outline-none focus:border-blue-600"
                    />
                  </label>

                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-1.5">
                      Phone chip type (most modern phones use arm64-v8a; leave unselected to keep all)
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {ABI_OPTIONS.map((abi) => {
                        const selected = config.splitAbis.includes(abi);
                        return (
                          <button
                            key={abi}
                            type="button"
                            onClick={() => {
                              const next = selected
                                ? config.splitAbis.filter((v) => v !== abi)
                                : [...config.splitAbis, abi];
                              update('splitAbis', next);
                            }}
                            className={`px-2 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                              selected
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {abi}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-1.5">
                      Screen sharpness (leave unselected to fit any screen)
                    </span>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {DPI_OPTIONS.map((dpi) => {
                        const selected = config.splitDpis.includes(dpi);
                        return (
                          <button
                            key={dpi}
                            type="button"
                            onClick={() => {
                              const next = selected
                                ? config.splitDpis.filter((v) => v !== dpi)
                                : [...config.splitDpis, dpi];
                              update('splitDpis', next);
                            }}
                            className={`px-2 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                              selected
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {dpi}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="block">
                    <span className="block text-xs font-medium text-slate-700 mb-1">
                      App languages (e.g. en, es — leave blank to keep every language)
                    </span>
                    <input
                      type="text"
                      value={config.splitLangs}
                      onChange={(e) => update('splitLangs', e.target.value)}
                      placeholder="All languages"
                      className="w-full sm:w-56 h-8 px-2.5 rounded-md border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </label>

                  <p className="text-xs text-slate-500 leading-relaxed">
                    Base APK and feature splits are always kept. If a filter matches nothing, the workflow automatically keeps all splits of that type so the app still installs.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 4. Signing & Releases */}
      <section className="p-5 sm:p-6 space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-sm font-semibold text-slate-900">04. Signing and releases</h2>
          <span className="text-xs text-slate-500">Output</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">APK signing key</span>
            <div className="flex p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'secrets', label: 'GitHub Secrets' },
                  { id: 'ephemeral', label: 'Ephemeral' },
                ] as { id: SigningMode; label: string }[]
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => update('signingMode', mode.id)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    config.signingMode === mode.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Keep latest releases</span>
            <input
              type="number"
              min={1}
              max={50}
              value={config.keepReleases}
              onChange={(e) => update('keepReleases', Math.max(1, Math.min(50, Number(e.target.value) || 5)))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </label>
        </div>

        {config.signingMode === 'secrets' ? (
          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Default keystore alias (used in setup commands)</span>
            <input
              type="text"
              value={config.keystoreAlias}
              onChange={(e) => update('keystoreAlias', e.target.value)}
              placeholder="morphe"
              className="w-full sm:w-56 h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </label>
        ) : (
          <div className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-200 bg-amber-50/70 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Ephemeral signing generates a new key every run, so Android will block installing updates over an earlier build. Use GitHub Secrets for in-place updates.
            </span>
          </div>
        )}

        <div className="space-y-2 pt-1">
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={config.generateObtainium}
              onChange={(e) => update('generateObtainium', e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            Include <code className="font-mono text-[11px]">obtainium.json</code> for automatic Android update checks
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={config.generateOptionsTemplate}
              onChange={(e) => update('generateOptionsTemplate', e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            Include <code className="font-mono text-[11px]">config/options.example.json</code> template
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={config.webhookNotification}
              onChange={(e) => update('webhookNotification', e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            Notify webhook secret (<code className="font-mono text-[11px]">WEBHOOK_URL</code>) when a release publishes
          </label>
        </div>
      </section>
    </div>
  );
}
