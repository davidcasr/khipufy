import Link from "next/link";
import type { Context } from "@/lib/chat/types";
import { hrefOf } from "./ui";

type Props = { text: string; nodes: Context["nodes"]; base: string };

/** `names` become links when the graph has them, and **words** are strong. Anything else stays as text. */
function Inline({ text, nodes, base }: Props): React.ReactNode {
  const find = (name: string) => nodes.find((n) => n.name.toLowerCase() === name.toLowerCase());
  return text.split(/(\*\*.+?\*\*|`[^`]+`)/).map((part, i) => {
    if (part.startsWith("**") && part.length > 4) {
      const inner = part.slice(2, -2);
      return (
        <strong key={i}>
          <Inline text={find(inner) ? `\`${inner}\`` : inner} nodes={nodes} base={base} />
        </strong>
      );
    }
    if (!part.startsWith("`") || part.length < 3) return part;
    const name = part.slice(1, -1);
    const node = find(name);
    if (!node) {
      return (
        <code key={i} className="mono">
          {name}
        </code>
      );
    }
    // People and features are read as words; everything else is a name in the code.
    return (
      <Link key={i} href={hrefOf(base, node)} className={node.kind === "person" || node.kind === "feature" ? undefined : "mono"}>
        {name}
      </Link>
    );
  });
}

const ITEM = /^\s*(?:[-*•]|(\d+)[.)])\s+/;

type Block = { type: "p" | "ul" | "ol"; lines: string[]; start?: number };

function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  let open = false;
  for (const line of text.split("\n")) {
    // Blank lines and --- rules only separate blocks.
    if (/^\s*-*\s*$/.test(line)) {
      open = false;
      continue;
    }
    const item = ITEM.exec(line);
    const last = blocks.at(-1);
    if (item) {
      const type = item[1] ? "ol" : "ul";
      const content = line.slice(item[0].length);
      // A blank line between two items does not start another list.
      if (last?.type === type) last.lines.push(content);
      else blocks.push({ type, lines: [content], start: item[1] ? Number(item[1]) : undefined });
    } else if (open && last) last.lines[last.lines.length - 1] += ` ${line.trim()}`;
    else blocks.push({ type: "p", lines: [line.replace(/^#+\s*/, "")] });
    // A line in bold is a title: what follows is another paragraph.
    open = !/^\*\*[^*]+\*\*:?$/.test(line.trim());
  }
  return blocks;
}

/**
 * The little Markdown the model is asked for: paragraphs, lists, bold and code. It never draws a link
 * or an image the model wrote, so an answer can only lead to pages of this workspace.
 */
export function AnswerText({ text, nodes, base }: Props) {
  return (
    <div className="prose">
      {blocksOf(text).map(({ type, lines, start }, i) => {
        const inline = (line: string) => <Inline text={line} nodes={nodes} base={base} />;
        if (type === "p") return <p key={i}>{inline(lines[0])}</p>;
        const items = lines.map((line, j) => <li key={j}>{inline(line)}</li>);
        return type === "ol" ? (
          <ol key={i} start={start}>
            {items}
          </ol>
        ) : (
          <ul key={i}>{items}</ul>
        );
      })}
    </div>
  );
}
