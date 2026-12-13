"use client";

import { useEffect, useState } from "react";

export function CopyButton({ value, text }: { value: string; text: { copy: string; copied: string } }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className="btn"
      // Without permission to write to the clipboard the message is still on screen to select.
      onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true), () => {})}
    >
      <span aria-live="polite">{copied ? text.copied : text.copy}</span>
    </button>
  );
}
