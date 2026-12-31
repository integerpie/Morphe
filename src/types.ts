export type PatchChannel = 'stable' | 'prerelease';
export type ApkSourceMode = 'private-release' | 'workflow-input' | 'local-dir';
export type SigningMode = 'secrets' | 'ephemeral';
export type ActiveView = 'builder' | 'files' | 'guide' | 'secrets';
export type SplitFilterMode = 'all' | 'filter';

export interface TargetApp {
  id: string;
  name: string;
  packageName: string;
  outputSlug: string;
  enabled: boolean;
  versionMode: 'auto' | 'pinned';
  pinnedVersion: string;
  inputFileName: string;
  useOptionsFile: boolean;
  enablePatches: string;
  disablePatches: string;
  custom?: boolean;
}

export interface WorkflowConfig {
  repoOwner: string;
  repoName: string;
  repoPrivate: boolean;
  cliRepo: string;
  patchesRepo: string;
  patchChannel: PatchChannel;
  javaVersion: '21' | '17';
  scheduleEnabled: boolean;
  scheduleCron: string;
  triggerOnPush: boolean;
  skipIfUnchanged: boolean;
  apkSource: ApkSourceMode;
  mergeSplitBundles: boolean;
  apkEditorRepo: string;
  splitFilterMode: SplitFilterMode;
  splitAbis: string[];
  splitDpis: string[];
  splitLangs: string;
  signingMode: SigningMode;
  keystoreAlias: string;
  keepReleases: number;
  generateObtainium: boolean;
  generateOptionsTemplate: boolean;
  webhookNotification: boolean;
  apps: TargetApp[];
}

export interface GeneratedFile {
  path: string;
  label: string;
  language: 'yaml' | 'bash' | 'json' | 'markdown' | 'text';
  content: string;
  description: string;
  executable?: boolean;
}

export const DEFAULT_APPS: TargetApp[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    packageName: 'com.google.android.youtube',
    outputSlug: 'youtube-morphe',
    enabled: true,
    versionMode: 'auto',
    pinnedVersion: '',
    inputFileName: 'youtube.apk',
    useOptionsFile: false,
    enablePatches: '',
    disablePatches: '',
  },
  {
    id: 'youtube-music',
    name: 'YouTube Music',
    packageName: 'com.google.android.apps.youtube.music',
    outputSlug: 'youtube-music-morphe',
    enabled: true,
    versionMode: 'auto',
    pinnedVersion: '',
    inputFileName: 'youtube-music.apk',
    useOptionsFile: false,
    enablePatches: '',
    disablePatches: '',
  },
  {
    id: 'reddit',
    name: 'Reddit',
    packageName: 'com.reddit.frontpage',
    outputSlug: 'reddit-morphe',
    enabled: false,
    versionMode: 'auto',
    pinnedVersion: '',
    inputFileName: 'reddit.apk',
    useOptionsFile: false,
    enablePatches: '',
    disablePatches: '',
  },
];

export const DEFAULT_CONFIG: WorkflowConfig = {
  repoOwner: 'your-username',
  repoName: 'morphe-auto-patch',
  repoPrivate: true,
  cliRepo: 'MorpheApp/morphe-desktop',
  patchesRepo: 'MorpheApp/morphe-patches',
  patchChannel: 'stable',
  javaVersion: '21',
  scheduleEnabled: true,
  scheduleCron: '0 4 * * *',
  triggerOnPush: true,
  skipIfUnchanged: true,
  apkSource: 'private-release',
  mergeSplitBundles: true,
  apkEditorRepo: 'REAndroid/APKEditor',
  splitFilterMode: 'all',
  splitAbis: [],
  splitDpis: [],
  splitLangs: '',
  signingMode: 'secrets',
  keystoreAlias: 'morphe',
  keepReleases: 5,
  generateObtainium: true,
  generateOptionsTemplate: true,
  webhookNotification: false,
  apps: DEFAULT_APPS,
};

export const ABI_OPTIONS = ['arm64-v8a', 'armeabi-v7a', 'x86_64', 'x86'] as const;
export const DPI_OPTIONS = ['xxxhdpi', 'xxhdpi', 'xhdpi', 'hdpi', 'mdpi', 'tvdpi'] as const;

export const SCHEDULE_PRESETS = [
  { label: 'Daily 04:00 UTC', cron: '0 4 * * *' },
  { label: 'Every 6 hours', cron: '0 */6 * * *' },
  { label: 'Weekly Monday', cron: '0 6 * * 1' },
  { label: 'Manual only', cron: '' },
];
