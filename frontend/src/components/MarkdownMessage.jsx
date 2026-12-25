import { useMemo, useState } from "react";
import hljs from "highlight.js/lib/core";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import python from "highlight.js/lib/languages/python";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import java from "highlight.js/lib/languages/java";
import xml from "highlight.js/lib/languages/xml";
import css from "highlight.js/lib/languages/css";
import sql from "highlight.js/lib/languages/sql";
import bash from "highlight.js/lib/languages/bash";
import json from "highlight.js/lib/languages/json";
import markdown from "highlight.js/lib/languages/markdown";
import plaintext from "highlight.js/lib/languages/plaintext";
import "highlight.js/styles/github-dark.css";

hljs.registerLanguage("c", c);
hljs.registerLanguage("cpp", cpp);
hljs.registerLanguage("python", python);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("java", java);
hljs.registerLanguage("xml", xml);
hljs.registerLanguage("css", css);
hljs.registerLanguage("sql", sql);
hljs.registerLanguage("bash", bash);
hljs.registerLanguage("json", json);
hljs.registerLanguage("markdown", markdown);
hljs.registerLanguage("plaintext", plaintext);

const LANGUAGE_ALIASES = {
  c: "c",
  h: "c",
  cpp: "cpp",
  "c++": "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  hh: "cpp",
  py: "python",
  python: "python",
  js: "javascript",
  jsx: "javascript",
  javascript: "javascript",
  node: "javascript",
  ts: "typescript",
  tsx: "typescript",
  typescript: "typescript",
  java: "java",
  html: "xml",
  htm: "xml",
  xml: "xml",
  svg: "xml",
  css: "css",
  sql: "sql",
  bash: "bash",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  json: "json",
  md: "markdown",
  markdown: "markdown",
  txt: "plaintext",
  text: "plaintext",
  plaintext: "plaintext",
};

const LANGUAGE_LABELS = {
  c: "C",
  cpp: "C++",
  python: "Python",
  javascript: "JavaScript",
  typescript: "TypeScript",
  java: "Java",
  xml: "HTML",
  css: "CSS",
  sql: "SQL",
  bash: "Bash",
  json: "JSON",
  markdown: "Markdown",
  plaintext: "Text",
};

const LANGUAGE_EXTENSIONS = {
  c: "c",
  cpp: "cpp",
  python: "py",
  javascript: "js",
  typescript: "ts",
  java: "java",
  xml: "html",
  css: "css",
  sql: "sql",
  bash: "sh",
  json: "json",
  markdown: "md",
  plaintext: "txt",
};

function normalizeLanguage(language) {
  const key = String(language || "").trim().toLowerCase();
  return LANGUAGE_ALIASES[key] || (hljs.getLanguage(key) ? key : "plaintext");
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function splitTableRow(row) {
  return row
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isTableSeparator(line) {
  return /^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)+\|?\s*$/.test(line);
}

function isBlockStart(line, nextLine) {
  return (
    /^\s*```/.test(line) ||
    /^\s*#{1,6}\s+/.test(line) ||
    /^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line) ||
    /^\s*>/.test(line) ||
    /^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(line) ||
    (line.includes("|") && nextLine && isTableSeparator(nextLine))
  );
}

function parseMarkdown(text) {
  const lines = String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fenceMatch = line.match(/^\s*```+\s*([^\s`]*)?.*$/);
    if (fenceMatch) {
      const lang = (fenceMatch[1] || "").trim();
      const codeLines = [];
      index += 1;

      while (index < lines.length && !/^\s*```+\s*$/.test(lines[index])) {
        codeLines.push(lines[index]);
        index += 1;
      }

      if (index < lines.length) index += 1;

      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    const headingMatch = line.match(/^\s*(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length,
        text: headingMatch[2],
      });
      index += 1;
      continue;
    }

    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
      blocks.push({ type: "hr" });
      index += 1;
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quoteLines = [];
      while (index < lines.length && /^\s*>/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^\s*>\s?/, ""));
        index += 1;
      }
      blocks.push({ type: "quote", text: quoteLines.join("\n") });
      continue;
    }

    if (
      line.includes("|") &&
      index + 1 < lines.length &&
      isTableSeparator(lines[index + 1])
    ) {
      const headers = splitTableRow(line);
      index += 2;
      const rows = [];

      while (
        index < lines.length &&
        lines[index].trim() &&
        lines[index].includes("|")
      ) {
        rows.push(splitTableRow(lines[index]));
        index += 1;
      }

      blocks.push({ type: "table", headers, rows });
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (index < lines.length) {
        const itemMatch = lines[index].match(/^\s*[-*+]\s+(.*)$/);
        if (!itemMatch) break;

        let item = itemMatch[1].trim();
        index += 1;

        while (
          index < lines.length &&
          lines[index].trim() &&
          /^\s{2,}\S/.test(lines[index]) &&
          !/^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(lines[index])
        ) {
          item += ` ${lines[index].trim()}`;
          index += 1;
        }

        items.push(item);
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items = [];
      while (index < lines.length) {
        const itemMatch = lines[index].match(/^\s*\d+[.)]\s+(.*)$/);
        if (!itemMatch) break;

        let item = itemMatch[1].trim();
        index += 1;

        while (
          index < lines.length &&
          lines[index].trim() &&
          /^\s{2,}\S/.test(lines[index]) &&
          !/^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(lines[index])
        ) {
          item += ` ${lines[index].trim()}`;
          index += 1;
        }

        items.push(item);
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    const paragraphLines = [line.trim()];
    index += 1;

    while (
      index < lines.length &&
      lines[index].trim() &&
      !isBlockStart(lines[index], lines[index + 1])
    ) {
      paragraphLines.push(lines[index].trim());
      index += 1;
    }

    blocks.push({ type: "paragraph", text: paragraphLines.join("\n") });
  }

  return blocks;
}

function renderPlainInline(text, keyPrefix) {
  const parts = text.split("\n");
  return parts.flatMap((part, index) =>
    index === 0
      ? [part]
      : [<br key={`${keyPrefix}-br-${index}`} />, part],
  );
}

function renderInline(text) {
  const pattern =
    /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|\[[^\]\n]+\]\([^)\s]+\))/g;
  const nodes = [];
  let lastIndex = 0;
  let match;
  let tokenIndex = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        ...renderPlainInline(
          text.slice(lastIndex, match.index),
          `plain-${tokenIndex}`,
        ),
      );
    }

    const token = match[0];
    const key = `inline-${tokenIndex}`;

    if (token.startsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-light-surface-container px-1.5 py-0.5 font-mono text-[0.85em] text-light-primary"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {renderInline(token.slice(2, -2))}
        </strong>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]\n]+)\]\(([^)\s]+)\)$/);
      const label = linkMatch?.[1] ?? token;
      const href = linkMatch?.[2] ?? "";

      if (/^https?:\/\//i.test(href)) {
        nodes.push(
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-light-primary underline underline-offset-2 hover:opacity-80"
          >
            {renderInline(label)}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(
        <em key={key}>{renderInline(token.slice(1, -1))}</em>,
      );
    }

    lastIndex = match.index + token.length;
    tokenIndex += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(
      ...renderPlainInline(text.slice(lastIndex), `plain-${tokenIndex}`),
    );
  }

  return nodes;
}

function CodeBlock({ code, language }) {
  const [copied, setCopied] = useState(false);
  const normalized = normalizeLanguage(language);
  const label =
    LANGUAGE_LABELS[normalized] || (language ? language.toUpperCase() : "Code");

  const highlighted = useMemo(() => {
    if (normalized === "plaintext") {
      return escapeHtml(code);
    }

    try {
      return hljs.highlight(code, {
        language: normalized,
        ignoreIllegals: true,
      }).value;
    } catch {
      return escapeHtml(code);
    }
  }, [code, normalized]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  function handleDownload() {
    const extension = LANGUAGE_EXTENSIONS[normalized] || "txt";
    const filename =
      normalized === "markdown" ? "document.md" : `main.${extension}`;
    const blob = new Blob([code], {
      type: normalized === "markdown" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="markdown-code overflow-hidden rounded-lg border border-[#30363d] bg-[#0d1117] shadow-sm">
      <div className="flex items-center justify-between gap-gutter-sm border-b border-[#30363d] bg-[#161b22] px-4 py-2">
        <span className="inline-flex items-center gap-gutter-xs font-mono text-xs font-medium uppercase tracking-wide text-slate-300">
          <span className="material-symbols-outlined text-sm text-slate-400" aria-hidden="true">
            code
          </span>
          {label}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded px-2 py-1 font-label text-label-sm text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              {copied ? "check" : "content_copy"}
            </span>
            {copied ? "Copied!" : "Copy code"}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            aria-label={`Download ${filenameFor(normalized)}`}
            title={`Download ${filenameFor(normalized)}`}
            className="inline-flex items-center gap-1 rounded px-2 py-1 font-label text-label-sm text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              download
            </span>
            <span className="hidden sm:inline">Download</span>
          </button>
        </div>
      </div>

      <pre className="m-0 overflow-x-auto p-4 text-[13px] leading-relaxed">
        <code
          className={`hljs language-${normalized} block bg-transparent p-0 font-mono`}
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
      </pre>
    </div>
  );
}

function filenameFor(language) {
  const extension = LANGUAGE_EXTENSIONS[language] || "txt";
  return language === "markdown" ? "document.md" : `main.${extension}`;
}

export default function MarkdownMessage({ text }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);

  if (blocks.length === 0) return null;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {blocks.map((block, blockIndex) => {
        const key = `block-${blockIndex}`;

        if (block.type === "code") {
          return (
            <CodeBlock
              key={key}
              code={block.code}
              language={block.lang}
            />
          );
        }

        if (block.type === "heading") {
          const HeadingTag = `h${Math.min(block.level, 6)}`;
          const headingClass =
            block.level <= 2
              ? "font-headline text-headline-sm text-light-on-surface"
              : "font-title text-title-md text-light-on-surface";

          return (
            <HeadingTag key={key} className={headingClass}>
              {renderInline(block.text)}
            </HeadingTag>
          );
        }

        if (block.type === "hr") {
          return (
            <hr
              key={key}
              className="border-light-outline-variant/60"
            />
          );
        }

        if (block.type === "quote") {
          return (
            <blockquote
              key={key}
              className="border-l-2 border-light-primary/60 bg-light-surface-container-low/60 py-1 pl-3 text-light-on-surface-variant"
            >
              {renderInline(block.text)}
            </blockquote>
          );
        }

        if (block.type === "ul") {
          return (
            <ul
              key={key}
              className="list-disc space-y-1 pl-6 marker:text-light-primary"
            >
              {block.items.map((item, itemIndex) => (
                <li key={`${key}-${itemIndex}`}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }

        if (block.type === "ol") {
          return (
            <ol
              key={key}
              className="list-decimal space-y-1 pl-6 marker:text-light-primary"
            >
              {block.items.map((item, itemIndex) => (
                <li key={`${key}-${itemIndex}`}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }

        if (block.type === "table") {
          return (
            <div
              key={key}
              className="overflow-x-auto rounded-md border border-light-outline-variant/60"
            >
              <table className="w-full border-collapse text-left">
                <thead className="bg-light-surface-container-low">
                  <tr>
                    {block.headers.map((header, headerIndex) => (
                      <th
                        key={`${key}-h-${headerIndex}`}
                        scope="col"
                        className="px-3 py-2 font-label text-label-md text-light-on-surface"
                      >
                        {renderInline(header)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/40">
                  {block.rows.map((row, rowIndex) => (
                    <tr key={`${key}-r-${rowIndex}`}>
                      {row.map((cell, cellIndex) => (
                        <td
                          key={`${key}-c-${rowIndex}-${cellIndex}`}
                          className="px-3 py-2 font-body text-body-sm text-light-on-surface"
                        >
                          {renderInline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return (
          <p
            key={key}
            className="whitespace-pre-wrap text-pretty font-body text-body-md leading-relaxed text-light-on-surface"
          >
            {renderInline(block.text)}
          </p>
        );
      })}
    </div>
  );
}
