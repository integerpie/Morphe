import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { GeneratedFile } from '../types';
import { downloadSingleFile } from '../utils/zip';

interface CodeViewerProps {
  file: GeneratedFile;
  maxHeightClass?: string;
}

function renderHighlightedLine(line: string, language: GeneratedFile['language']) {
  const trimmed = line.trimStart();

  if (language === 'yaml' || language === 'bash' || language === 'text') {
    if (trimmed.startsWith('#')) {
      return <span className="text-slate-400">{line}</span>;
    }
  }

  if (language === 'markdown') {
    if (trimmed.startsWith('#')) {
      return <span className="text-sky-300 font-semibold">{line}</span>;
    }
    if (trimmed.startsWith('>')) {
      return <span className="text-amber-200">{line}</span>;
    }
    if (trimmed.startsWith('|')) {
      return <span className="text-slate-300">{line}</span>;
    }
  }

  if (language === 'yaml') {
    const match = line.match(/^(\s*-?\s*)([A-Za-z0-9_.-]+)(:)(\s*)(.*)$/);
    if (match) {
      const [, indent, key, colon, space, value] = match;
      const isExpr = value.includes('${{');
      return (
        <>
          <span className="text-slate-400">{indent}</span>
          <span className="text-sky-300">{key}</span>
          <span className="text-slate-500">{colon}</span>
          <span>{space}</span>
          <span className={isExpr ? 'text-amber-300' : 'text-emerald-300'}>{value}</span>
        </>
      );
    }
  }

  if (language === 'json') {
    const keyVal = line.match(/^(\s*)("[^"]+")(:)(\s*)(.*)$/);
    if (keyVal) {
      const [, indent, key, colon, space, rest] = keyVal;
      const isBoolOrNull = /^(true|false|null)[,]?$/.test(rest);
      const isNumber = /^-?\d+(\.\d+)?[,]?$/.test(rest);
      const valueClass = isBoolOrNull
        ? 'text-violet-300'
        : isNumber
          ? 'text-amber-300'
          : rest.startsWith('"')
            ? 'text-emerald-300'
            : 'text-slate-200';
      return (
        <>
          <span>{indent}</span>
          <span className="text-sky-300">{key}</span>
          <span className="text-slate-500">{colon}</span>
          <span>{space}</span>
          <span className={valueClass}>{rest}</span>
        </>
      );
    }
  }

  if (language === 'bash') {
    if (trimmed.startsWith('echo ') || trimmed.startsWith('mkdir ') || trimmed.startsWith('chmod ') || trimmed.startsWith('java ') || trimmed.startsWith('curl ') || trimmed.startsWith('jq ')) {
      return <span className="text-emerald-200">{line}</span>;
    }
    if (/^(if|then|else|fi|do|done|while|local|exit|continue)\b/.test(trimmed)) {
      return <span className="text-violet-300">{line}</span>;
    }
    const assign = line.match(/^(\s*)([A-Z_][A-Z0-9_]*)(=)(.*)$/);
    if (assign) {
      const [, indent, name, eq, value] = assign;
      return (
        <>
          <span>{indent}</span>
          <span className="text-sky-300">{name}</span>
          <span className="text-slate-400">{eq}</span>
          <span className="text-emerald-300">{value}</span>
        </>
      );
    }
  }

  return <span className="text-slate-200">{line}</span>;
}

export function CodeViewer({ file, maxHeightClass = 'max-h-[68vh]' }: CodeViewerProps) {
  const [copied, setCopied] = useState(false);

  const lines = file.content.replace(/\n$/, '').split('\n');
  const byteCount = new TextEncoder().encode(file.content).length;
  const sizeLabel = byteCount >= 1024 ? `${(byteCount / 1024).toFixed(1)} KB` : `${byteCount} B`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const area = document.createElement('textarea');
      area.value = file.content;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <div className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 overflow-hidden flex flex-col">
      <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-slate-800 bg-slate-950/60">
        <div className="min-w-0">
          <p className="font-mono text-xs font-medium text-slate-200 truncate">{file.path}</p>
          <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
            <span className="tabular-nums">{lines.length} lines</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{sizeLabel}</span>
            {file.executable && (
              <>
                <span aria-hidden="true">·</span>
                <span>chmod +x</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={() => downloadSingleFile(file)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
            title={`Download ${file.label}`}
          >
            <Download className="w-3.5 h-3.5" />
            Save
          </button>
        </div>
      </div>

      <div className={`overflow-auto code-scroll ${maxHeightClass}`}>
        <pre className="p-4 text-[12.5px] leading-6 font-mono m-0">
          <code>
            {lines.map((line, idx) => (
              <div key={idx} className="table-row hover:bg-slate-800/50">
                <span className="table-cell select-none pr-4 text-right text-slate-600 tabular-nums w-9">
                  {idx + 1}
                </span>
                <span className="table-cell whitespace-pre">
                  {renderHighlightedLine(line, file.language)}
                </span>
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}
