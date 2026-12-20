import React, { useMemo } from 'react';
import DOMPurify from 'dompurify';
import katex from 'katex';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineMarkdownAndMath(line: string): string {
  // Replace inline $...$ LaTeX first
  const segments = line.split(/(\$[^$\n]+\$)/g);
  return segments
    .map((seg) => {
      if (seg.startsWith('$') && seg.endsWith('$') && seg.length > 2) {
        const tex = seg.slice(1, -1);
        try {
          return katex.renderToString(tex, { throwOnError: false, displayMode: false });
        } catch {
          return `<code>${escapeHtml(tex)}</code>`;
        }
      }
      let safe = escapeHtml(seg);
      safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      safe = safe.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      safe = safe.replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 text-[0.85em] font-mono bg-slate-100 dark:bg-slate-800 rounded">$1</code>');
      return safe;
    })
    .join('');
}

export function RichMarkdownLatex({ content, className = '' }: { content: string; className?: string }) {
  const blocks = useMemo(() => {
    const out: Array<
      | { kind: 'code'; language: string; code: string }
      | { kind: 'math'; tex: string }
      | { kind: 'h2' | 'h3'; text: string }
      | { kind: 'ul'; items: string[] }
      | { kind: 'p'; text: string }
    > = [];

    const lines = (content || '').split('\n');
    let i = 0;

    while (i < lines.length) {
      const trimmed = lines[i].trim();

      // Fenced code block
      if (trimmed.startsWith('```')) {
        const language = trimmed.slice(3).trim() || 'text';
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        i++;
        out.push({ kind: 'code', language, code: codeLines.join('\n') });
        continue;
      }

      // Display math block $$...$$
      if (trimmed.startsWith('$$')) {
        if (trimmed.endsWith('$$') && trimmed.length > 4) {
          out.push({ kind: 'math', tex: trimmed.slice(2, -2).trim() });
          i++;
          continue;
        }
        const mathLines: string[] = [trimmed.slice(2)];
        i++;
        while (i < lines.length && !lines[i].trim().endsWith('$$')) {
          mathLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) {
          mathLines.push(lines[i].trim().slice(0, -2));
          i++;
        }
        out.push({ kind: 'math', tex: mathLines.join('\n').trim() });
        continue;
      }

      if (trimmed.startsWith('### ')) {
        out.push({ kind: 'h3', text: trimmed.slice(4) });
        i++;
        continue;
      }

      if (trimmed.startsWith('## ')) {
        out.push({ kind: 'h2', text: trimmed.slice(3) });
        i++;
        continue;
      }

      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        const items: string[] = [];
        while (i < lines.length && (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))) {
          items.push(lines[i].trim().slice(2));
          i++;
        }
        out.push({ kind: 'ul', items });
        continue;
      }

      if (!trimmed) {
        i++;
        continue;
      }

      const paraLines: string[] = [trimmed];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !lines[i].trim().startsWith('#') &&
        !lines[i].trim().startsWith('```') &&
        !lines[i].trim().startsWith('$$') &&
        !lines[i].trim().startsWith('- ')
      ) {
        paraLines.push(lines[i].trim());
        i++;
      }
      out.push({ kind: 'p', text: paraLines.join(' ') });
    }

    return out;
  }, [content]);

  return (
    <div className={`space-y-4 leading-relaxed text-slate-700 dark:text-slate-300 ${className}`}>
      {blocks.map((b, idx) => {
        if (b.kind === 'h2') {
          return (
            <h2
              key={idx}
              className="text-xl md:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 pt-2"
            >
              {b.text}
            </h2>
          );
        }
        if (b.kind === 'h3') {
          return (
            <h3
              key={idx}
              className="text-lg font-semibold text-slate-900 dark:text-slate-100 pt-1"
            >
              {b.text}
            </h3>
          );
        }
        if (b.kind === 'code') {
          return (
            <div
              key={idx}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 overflow-x-auto"
            >
              <div className="px-4 py-2 border-b border-slate-800 text-xs font-mono text-slate-400 flex items-center justify-between">
                <span>{b.language}</span>
              </div>
              <pre className="p-4 text-xs md:text-sm font-mono leading-relaxed overflow-x-auto">
                <code>{b.code}</code>
              </pre>
            </div>
          );
        }
        if (b.kind === 'math') {
          const html = DOMPurify.sanitize(
            katex.renderToString(b.tex, { throwOnError: false, displayMode: true })
          );
          return (
            <div
              key={idx}
              className="py-3 px-4 overflow-x-auto rounded-lg bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }
        if (b.kind === 'ul') {
          return (
            <ul key={idx} className="list-disc pl-6 space-y-1.5">
              {b.items.map((item, j) => (
                <li
                  key={j}
                  dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(renderInlineMarkdownAndMath(item)),
                  }}
                />
              ))}
            </ul>
          );
        }
        return (
          <p
            key={idx}
            dangerouslySetInnerHTML={{
              __html: DOMPurify.sanitize(renderInlineMarkdownAndMath(b.text)),
            }}
          />
        );
      })}
    </div>
  );
}

export function SanitizedHtmlBlock({ html }: { html: string }) {
  const clean = useMemo(
    () =>
      DOMPurify.sanitize(html || '', {
        FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'style'],
        FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
      }),
    [html]
  );

  return (
    <div
      className="text-slate-700 dark:text-slate-300"
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
}
