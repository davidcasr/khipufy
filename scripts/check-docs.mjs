// Checks the rules of .claude/rules/docs.md that a machine can check: links, names, lengths and headings.
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const FOLDERS = {
  features: { name: /^[a-z0-9-]+\.md$/, maxLines: 150 },
  decisions: { name: /^\d{4}-[a-z0-9-]+\.md$/, maxLines: 40 },
  log: { name: /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/, maxLines: 50 },
};
const STATUS = /^- \*\*Status:\*\* (Accepted|Superseded by \[?\d{4}\b.*)$/m;

const problems = [];
const decisions = new Map();
const files = [...globSync("docs/**/*.md", { cwd: root }), "README.md", "functions/README.md"].map((file) => file.replaceAll("\\", "/"));

for (const file of files) {
  const report = (problem) => problems.push(`${file}: ${problem}`);
  const text = readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");
  const prose = text.replace(/^```[\s\S]*?^```/gm, "");

  for (const [, target] of prose.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const path = decodeURIComponent(target.split("#")[0]);
    if (!existsSync(join(root, dirname(file), path))) report(`broken link to ${target}`);
  }

  const [, folder, name] = /^docs\/([^/]+)\/(.+)$/.exec(file) ?? [];
  if (!folder) continue;
  const rules = FOLDERS[folder];
  if (!rules) {
    report(`unknown folder docs/${folder}`);
    continue;
  }
  if (!rules.name.test(name)) report("the file name does not follow the pattern of its folder");
  const lines = text.trimEnd().split("\n").length;
  if (lines > rules.maxLines) report(`${lines} lines, the limit is ${rules.maxLines}`);

  if (folder === "decisions") {
    const number = name.slice(0, 4);
    if (decisions.has(number)) report(`number ${number} is already used by ${decisions.get(number)}`);
    decisions.set(number, name);
    if (!text.startsWith(`# ${number}. `)) report(`the title must start with "# ${number}. "`);
    if (!STATUS.test(text)) report('the status must be "Accepted" or "Superseded by NNNN"');
  }
  if (folder === "log" && !text.startsWith(`# ${name.slice(0, 10)} · `)) {
    report(`the title must start with "# ${name.slice(0, 10)} · "`);
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`${files.length} documents checked, no problems`);
