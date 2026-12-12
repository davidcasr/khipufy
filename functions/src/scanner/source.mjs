// What the rules look at: which files count as code, and their text without comments.

/** Extension -> language. Only these make a repo a running service. */
const CODE = {
  c: "C", cc: "C++", cpp: "C++", h: "C++", hpp: "C++", cs: "C#", go: "Go", java: "Java", js: "JavaScript",
  cjs: "JavaScript", mjs: "JavaScript", jsx: "JavaScript", kt: "Kotlin", php: "PHP", py: "Python",
  rb: "Ruby", rs: "Rust", scala: "Scala", swift: "Swift", ts: "TypeScript", tsx: "TypeScript",
  ex: "Elixir", exs: "Elixir", pl: "Perl", dart: "Dart",
};
const CONFIG = new Set(["yaml", "yml", "properties", "json", "toml", "xml", "ini", "conf"]);
const HASH_COMMENTS = new Set(["py", "rb", "sh", "bash", "yaml", "yml", "php", "ex", "exs", "pl", "toml", "properties"]);
const MULTILINE_QUOTES = new Set(["php", "rb", "sh", "bash", "rs", "pl"]);

export const MAX_FILE_BYTES = 512 * 1024;

const SKIPPED_FOLDERS =
  /(^|\/)(node_modules|vendor|third_party|dist|build|out|target|bin|obj|\.git|\.next|\.venv|genproto|generated|__generated__|testdata|fixtures|__mocks__|mocks?|tests?|__tests__|spec|specs|cypress|e2e)\//i;
const SKIPPED_FILES =
  /(_test\.go|_test\.py|(^|\/)test_[^/]*\.py|(^|\/)(cypress|playwright|jest|vitest)\.config\.[a-z]+|[.-](test|spec|stories|min|d)\.[a-z]+|Tests?\.(java|kt|cs|scala|php)|_spec\.rb|\.pb\.(go|cc|h)|_pb2?(_grpc)?\.(py|js|ts|rb)|(^|\/)(package-lock|packages\.lock|composer|tsconfig[^/]*|renovate)\.json|pnpm-lock\.yaml)$/i;
/** They describe every service at once, so nothing in them says what this repo calls. */
const DEPLOY_FILES =
  /(^|\/)(\.github|\.gitlab|\.circleci|k8s|kubernetes|helm|charts|terraform|deploy|deployment)\/|(^|\/)[^/]*(compose|docker|skaffold|kustomization|openapi|swagger)[^/]*\.(ya?ml|json)$/i;

const extensionOf = (path) => /\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase() ?? "";

/** "code", "config", "sql", "shell" or null when the file is of no use to the rules. */
export function classify(path) {
  if (SKIPPED_FOLDERS.test(path) || SKIPPED_FILES.test(path)) return null;
  const extension = extensionOf(path);
  if (extension === "sql") return "sql";
  if (extension === "sh" || extension === "bash") return "shell";
  if (CODE[extension]) return "code";
  if (CONFIG.has(extension) && !DEPLOY_FILES.test(path)) return "config";
  return null;
}

/**
 * Reads a file into { path, type, text, strings, lineAt }. `text` keeps every position of the
 * original but has blanks where the comments were, so a commented-out query is not a finding.
 */
export function parseFile(path, original) {
  const type = classify(path);
  const extension = extensionOf(path);
  const file = { path, type, language: CODE[extension] ?? null, bytes: original.length, strings: [] };
  let text = original;

  if (type === "code" || type === "shell" || type === "config") {
    const hash = HASH_COMMENTS.has(extension);
    const multiline = MULTILINE_QUOTES.has(extension);
    const newline = multiline ? "" : "\\n";
    const pattern = new RegExp(
      [
        `"""[\\s\\S]*?"""`,
        `'''[\\s\\S]*?'''`,
        "`(?:\\\\[\\s\\S]|[^`\\\\])*`",
        `"(?:\\\\[\\s\\S]|[^"\\\\${newline}])*"`,
        // A Rust lifetime or a C char is not the start of a text.
        extension === "rs" ? null : `'(?:\\\\[\\s\\S]|[^'\\\\${newline}])*'`,
        hash ? `(?<![^\\s;])#(?!\\[)[^\\n]*` : null,
        type === "code" && extension !== "py" && extension !== "rb" ? `//[^\\n]*|/\\*[\\s\\S]*?\\*/` : null,
        extension === "xml" ? `<!--[\\s\\S]*?-->` : null,
      ]
        .filter(Boolean)
        .join("|"),
      "g",
    );
    text = original.replace(pattern, (match, offset) => {
      if (/^["'`]/.test(match)) {
        const size = /^("""|''')/.test(match) ? 3 : 1;
        file.strings.push({ start: offset, end: offset + match.length, value: match.slice(size, -size) });
        return match;
      }
      return match.replace(/[^\n]/g, " ");
    });
  } else if (type === "sql") {
    // Values go too: a product description can say "from" as well as a query.
    text = original.replace(/'(?:''|[^'])*'|--[^\n]*|\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n']/g, " "));
  }
  file.text = text;

  const breaks = [];
  for (let i = original.indexOf("\n"); i !== -1; i = original.indexOf("\n", i + 1)) breaks.push(i);
  file.lineAt = (position) => {
    let low = 0;
    let high = breaks.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (breaks[middle] < position) low = middle + 1;
      else high = middle;
    }
    return low + 1;
  };
  return file;
}
