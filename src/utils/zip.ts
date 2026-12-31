import JSZip from 'jszip';
import { GeneratedFile } from '../types';

export async function downloadRepoZip(repoName: string, files: GeneratedFile[]): Promise<void> {
  const zip = new JSZip();
  const folderName = repoName.trim().replace(/[^a-zA-Z0-9._-]/g, '-') || 'morphe-auto-patch';
  const root = zip.folder(folderName);
  if (!root) {
    throw new Error('Could not initialize archive.');
  }

  for (const file of files) {
    root.file(file.path, file.content, file.executable ? { unixPermissions: '755' } : undefined);
  }

  const blob = await zip.generateAsync({ type: 'blob', platform: 'UNIX' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${folderName}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadSingleFile(file: GeneratedFile): void {
  const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.label;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
