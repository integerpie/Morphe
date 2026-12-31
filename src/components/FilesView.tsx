import { useState } from 'react';
import { FileCode2, FileText, Terminal, Download } from 'lucide-react';
import { GeneratedFile } from '../types';
import { CodeViewer } from './CodeViewer';

interface FilesViewProps {
  repoName: string;
  files: GeneratedFile[];
  onDownloadZip: () => void;
}

function fileIcon(file: GeneratedFile) {
  if (file.language === 'bash') return <Terminal className="w-4 h-4 text-slate-500 shrink-0" />;
  if (file.language === 'markdown' || file.language === 'text') return <FileText className="w-4 h-4 text-slate-500 shrink-0" />;
  return <FileCode2 className="w-4 h-4 text-slate-500 shrink-0" />;
}

export function FilesView({ repoName, files, onDownloadZip }: FilesViewProps) {
  const [selectedPath, setSelectedPath] = useState(files[0]?.path ?? '');
  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const totalBytes = files.reduce((sum, f) => sum + new TextEncoder().encode(f.content).length, 0);
  const totalLines = files.reduce((sum, f) => sum + f.content.replace(/\n$/, '').split('\n').length, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Repository files</h1>
          <p className="text-sm text-slate-600 mt-1 flex items-center flex-wrap gap-2">
            <span className="font-mono text-slate-800">{repoName || 'morphe-auto-patch'}/</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{files.length} files</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{totalLines} lines</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{(totalBytes / 1024).toFixed(1)} KB total</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadZip}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Download archive (.zip)
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {files.map((file) => {
            const active = activeFile?.path === file.path;
            const lines = file.content.replace(/\n$/, '').split('\n').length;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start gap-3 ${
                  active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="mt-0.5">{fileIcon(file)}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-xs truncate ${active ? 'font-semibold text-blue-800' : 'font-medium text-slate-900'}`}>
                      {file.path}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">{lines}L</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{file.description}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8">
          {activeFile && <CodeViewer file={activeFile} maxHeightClass="max-h-[72vh]" />}
        </div>
      </div>
    </div>
  );
}
