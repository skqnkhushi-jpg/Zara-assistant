import React, { useState } from 'react';
import { Check, Code2, Copy, Eye } from 'lucide-react';
import type { CodeSnippet } from '../types/zara';

interface CodeCardProps {
  snippet: CodeSnippet;
}

export default function CodeCard({ snippet }: CodeCardProps) {
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const isHtml = snippet.language.toLowerCase().includes('html');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-white/10 bg-[#121017] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-white/8 bg-[#17151D]">
        <div className="flex items-center gap-2 text-xs text-[#E5DDD5]">
          <Code2 className="w-4 h-4 text-[#FB7185] shrink-0" />
          <span className="font-medium truncate max-w-[220px]">{snippet.title}</span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="font-mono text-white/55">{snippet.language || 'code'}</span>
        </div>

        <div className="flex items-center gap-2">
          {isHtml && (
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 text-[#F7F3EE] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FB7185]"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showPreview ? 'Show Code' : 'Live Preview'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 text-[#F7F3EE] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FB7185]"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {showPreview && isHtml ? (
        <div className="bg-white h-64 w-full">
          <iframe
            title={snippet.title}
            srcDoc={snippet.code}
            sandbox="allow-scripts"
            className="w-full h-full border-0"
          />
        </div>
      ) : (
        <pre className="p-4 overflow-x-auto text-xs leading-relaxed text-[#E7E0D8] font-mono max-h-72 scrollbar-thin">
          <code>{snippet.code}</code>
        </pre>
      )}
    </div>
  );
}
