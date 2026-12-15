"use client";

import { useMemo, useState } from "react";
import { Check, Copy, TerminalSquare } from "lucide-react";
import hljs from "highlight.js/lib/common";

export default function CodeBlock({ code, language }: { code: string; language?: string | null }) {
  const [copied, setCopied] = useState(false);
  const highlighted = useMemo(() => {
    const requested = language?.toLowerCase();
    if (requested && hljs.getLanguage(requested)) {
      return hljs.highlight(code, { language: requested }).value;
    }
    return hljs.highlightAuto(code).value;
  }, [code, language]);

  async function copyPayload() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="code-shell">
      <div className="code-topline">
        <span><TerminalSquare size={13} /> {language || "text"}</span>
        <button type="button" className="copy-button" onClick={copyPayload}>
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "COPIED" : "COPY PAYLOAD"}
        </button>
      </div>
      <pre className="code-content"><code className="hljs" dangerouslySetInnerHTML={{ __html: highlighted }} /></pre>
    </div>
  );
}
