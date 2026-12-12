// Tables read and written by SQL, both in .sql files and inside the strings of any language.

const NAME = String.raw`(?:"[^"\n]+"|\x60[^\x60\n]+\x60|\[[^\]\n]+\]|[A-Za-z_][\w$]*(?![\w$]))`;
const TABLE = String.raw`(${NAME}(?:\s*\.\s*${NAME}){0,2})`;
const IF = String.raw`(?:IF\s+(?:NOT\s+)?EXISTS\s+)?`;

/** [operation, access, pattern]. The order matters only for reading the code. */
const STATEMENTS = [
  ["CREATE TABLE", "owns", String.raw`\bCREATE\s+(?:UNLOGGED\s+)?TABLE\s+${IF}${TABLE}`],
  ["ALTER TABLE", "alters", String.raw`\bALTER\s+TABLE\s+${IF}(?:ONLY\s+)?${TABLE}`],
  ["DROP TABLE", "alters", String.raw`\bDROP\s+TABLE\s+${IF}${TABLE}`],
  ["TRUNCATE", "writes", String.raw`\bTRUNCATE\s+(?:TABLE\s+)?(?:ONLY\s+)?${TABLE}`],
  ["INSERT", "writes", String.raw`\b(?:INSERT\s+(?:IGNORE\s+)?|REPLACE\s+)INTO\s+${TABLE}`],
  ["UPDATE", "writes", String.raw`\bUPDATE\s+(?:ONLY\s+)?${TABLE}(?:\s+(?:AS\s+)?(?!SET\b)\w+)?\s+SET\b`],
  ["DELETE", "writes", String.raw`\bDELETE\s+FROM\s+(?:ONLY\s+)?${TABLE}`],
  ["MERGE", "writes", String.raw`\bMERGE\s+INTO\s+${TABLE}`],
  ["COPY", "writes", String.raw`\bCOPY\s+${TABLE}\s*(?:\([^)]*\)\s*)?FROM\b`],
  ["COPY", "reads", String.raw`\bCOPY\s+${TABLE}\s*(?:\([^)]*\)\s*)?TO\b`],
  ["LOCK", "reads", String.raw`\bLOCK\s+TABLE\s+(?:ONLY\s+)?${TABLE}`],
  // Not "DELETE FROM", "IS DISTINCT FROM x" nor "EXTRACT(day FROM x)".
  ["SELECT", "reads", String.raw`(?<!\bDELETE\s+)(?<!\bDISTINCT\s+)(?<!\((?:\s*\w+\s+))\bFROM\s+(?:ONLY\s+)?${TABLE}(?!\s*\()`],
  ["SELECT", "reads", String.raw`\bJOIN\s+(?:LATERAL\s+)?(?:ONLY\s+)?${TABLE}(?!\s*\()`],
].map(([op, access, source]) => ({ op, access, pattern: new RegExp(source, "gi") }));

const LOOKS_LIKE_SQL =
  /\b(SELECT\b[\s\S]*\bFROM|INSERT\s+INTO|REPLACE\s+INTO|UPDATE\s+[\s\S]+?\sSET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE|TRUNCATE\s|LOCK\s+TABLE|MERGE\s+INTO|COPY\s)\b/i;
/** Lower case text also says "select a file from the list": it needs one more sign of being SQL. */
const SQL_SIGNS = /\b(where|join|order\s+by|group\s+by|limit|values|returning)\b|=|\*|\bset\b/i;
const NOT_TABLES = new Set(
  "the a an your this that our it its their here there stdin stdout select lateral unnest values only dual set where and or".split(" "),
);
const SYSTEM_SCHEMAS = /^(information_schema|pg_catalog|pg_|sys\.|sqlite_)/;

/** accounting."order" and Accounting.Order are the same table unless the quotes keep the case. */
export function tableName(raw) {
  return raw
    .match(new RegExp(NAME, "g"))
    .map((part) => (/^["\x60[]/.test(part) ? part.slice(1, -1).trim() : part.toLowerCase()))
    .join(".");
}

function statements(sql) {
  const views = new Set();
  for (const [, raw] of sql.matchAll(new RegExp(String.raw`(?:\bWITH\s+(?:RECURSIVE\s+)?|,\s*)(${NAME})\s*(?:\([^)]*\)\s*)?AS\s+(?:NOT\s+)?(?:MATERIALIZED\s+)?\(`, "gi"))) {
    views.add(tableName(raw));
  }
  const found = [];
  for (const { op, access, pattern } of STATEMENTS) {
    for (const match of sql.matchAll(pattern)) {
      const name = tableName(match[1]);
      const last = name.split(".").at(-1);
      if (views.has(name) || SYSTEM_SCHEMAS.test(name) || NOT_TABLES.has(last) || /^\d|^pg_/.test(last)) continue;
      found.push({ op, access, table: name, index: match.index });
    }
  }
  return found;
}

/** Joins "SELECT a " + "FROM b", which many languages split over several strings. */
function sqlTexts(file) {
  const texts = [];
  for (let i = 0; i < file.strings.length; i++) {
    const first = file.strings[i];
    let { value, end } = first;
    if (!/\b(SELECT|INSERT|UPDATE|DELETE|WITH|CREATE|ALTER|COPY|LOCK|MERGE|TRUNCATE|DROP|REPLACE)\b/i.test(value)) continue;
    while (i + 1 < file.strings.length && /^\s*[+.&]?\s*[frbu]?$/i.test(file.text.slice(end, file.strings[i + 1].start))) {
      const next = file.strings[++i];
      value += " ".repeat(Math.max(1, next.start - end)) + next.value;
      end = next.end;
    }
    // "\"order\"" is "order" for the database. The blank keeps the positions.
    texts.push({ start: first.start + 1, value: value.replace(/\\(["'`])/g, " $1") });
  }
  return texts;
}

/** Findings of one file: { table, access, op, line, extractor, confidence }. */
export function findSql(file) {
  let texts = [];
  if (file.type === "sql") texts = [{ start: 0, value: file.text }];
  else if (file.type === "code") texts = sqlTexts(file);
  else if (file.type === "shell") {
    // Here-documents and psql -c "..." alike: the whole script, when it calls a SQL client.
    if (/\b(psql|mysql|sqlcmd|sqlite3)\b/.test(file.text)) texts = [{ start: 0, value: file.text }];
  }
  return texts.flatMap(({ start, value }) => {
    const embedded = file.type !== "sql";
    if (embedded && !LOOKS_LIKE_SQL.test(value)) return [];
    const shouted = /\b(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|LOCK|COPY|MERGE|TRUNCATE|DROP)\b/.test(value);
    if (embedded && !shouted && !SQL_SIGNS.test(value)) return [];
    return statements(value).map(({ op, access, table, index }) => ({
      table,
      access,
      op,
      line: file.lineAt(start + index),
      extractor: "sql",
      via: "raw_sql",
      confidence: table.includes(".") ? 0.95 : shouted ? 0.85 : 0.7,
    }));
  });
}
