// Turns the files and the git history of one repo into nodes, edges and evidence.
import { findAddresses, findCalls, findDatabases, findQueues, normalizeName } from "./connections.mjs";
import { findEntities, findOrm } from "./orm.mjs";
import { collectPeople } from "./people.mjs";
import { classify, MAX_FILE_BYTES, parseFile } from "./source.mjs";
import { findSql } from "./sql.mjs";

export { classify, MAX_FILE_BYTES };

const EVIDENCE_PER_EDGE = 5;
const MAX_LINES = 2_000_000_000;

/** Schema "accounting" belongs to service "accounting", and "catalog" to "product-catalog". */
function ownsSchema(service, table) {
  const [schema, name] = table.split(".");
  return Boolean(name) && normalizeName(service).split("-").includes(normalizeName(schema));
}

/**
 * @param {object} repo
 * @param {string} repo.fullName "org/name"
 * @param {string} repo.commitSha commit the files were read at
 * @param {{path: string, text: string}[]} repo.files
 * @param {object[]} repo.commits newest first: { name, email, login, date, additions, deletions }
 * @param {object[]} [repo.reviews] { login, date }
 * @param {string[]} [repo.knownRepos] "org/name" of every repo in the workspace
 */
export function scanRepo({ fullName, commitSha, files: sources, commits, reviews, knownRepos = [] }) {
  const name = fullName.split("/").pop();
  const files = sources.filter((f) => classify(f.path)).map((f) => parseFile(f.path, f.text));

  const nodes = new Map();
  const edges = new Map();
  const node = (kind, key, data = {}) => {
    const id = `${kind}:${key}`;
    const known = nodes.get(id);
    if (known) known.confidence = Math.max(known.confidence, data.confidence ?? 1);
    else nodes.set(id, { kind, key: id, name: key, owned: false, confidence: 1, ...data });
    return { kind, key: id };
  };
  const edge = (src, dst, kind, finding, props = {}) => {
    if (src.key === dst.key) return;
    const id = `${src.key} ${kind} ${dst.key}`;
    let entry = edges.get(id);
    if (!entry) {
      entry = { src, dst, kind, confidence: 0, props: {}, evidence: [], count: 0, env: new Set() };
      edges.set(id, entry);
    }
    if (finding.confidence > entry.confidence) {
      entry.confidence = finding.confidence;
      entry.props = { ...entry.props, ...props };
    } else {
      entry.props = { ...props, ...entry.props };
    }
    entry.count += 1;
    for (const name of [finding.env ?? []].flat()) entry.env.add(name);
    const detail = { ...(finding.op && { op: finding.op }), ...(finding.hardcodedPassword && { hardcoded_password: true }) };
    entry.evidence.push({
      path: finding.file.path,
      line_start: finding.line,
      line_end: finding.line,
      extractor: finding.extractor,
      detail,
      confidence: finding.confidence,
    });
  };

  // ---------------------------------------------------------------- the repo and its service
  const bytes = {};
  for (const file of files) if (file.language) bytes[file.language] = (bytes[file.language] ?? 0) + file.bytes;
  const language = Object.entries(bytes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const repo = node("repo", fullName, { name, owned: true, props: { language } });
  // A repo without code (contracts, infrastructure) is not a service: what it says hangs from the repo.
  const self = language ? node("service", name, { owned: true, props: { language } }) : repo;
  if (language) edges.set("contains", { src: repo, dst: self, kind: "contains", confidence: 1, props: {}, evidence: [], count: 1, env: new Set() });

  // ---------------------------------------------------------------- tables
  const entities = findEntities(files);
  const sql = files.flatMap((file) =>
    findSql(file).map((f) => ({ ...f, file, table: (file.language && entities.get(f.table)) || f.table })),
  );
  const tables = [...sql, ...findOrm(files)];
  const created = new Set(tables.filter((f) => f.access === "owns").map((f) => f.table));
  for (const finding of tables) {
    const table = node("table", finding.table, { confidence: finding.confidence });
    if (finding.access === "owns") {
      edge(self, table, "owns", { ...finding, confidence: language ? 0.95 : 0.7 });
    } else if (finding.access === "alters") {
      // Changing a table this repo creates is its own migration. Changing someone else's is a write.
      if (!created.has(finding.table)) edge(self, table, "writes", finding, { via: finding.via, schema_change: true });
    } else if (!((finding.file.type === "sql" || !language) && finding.access === "writes" && created.has(finding.table))) {
      // Rows inserted by the repo that creates the table, next to it or from a script, are seed data.
      edge(self, table, finding.access, finding, { via: finding.via });
    }
    if (language && ownsSchema(name, finding.table) && finding.access !== "owns") {
      edge(self, table, "owns", { ...finding, confidence: 0.9 }, { by: "schema_name" });
    }
  }

  // ---------------------------------------------------------------- databases
  for (const file of files) {
    if (file.type !== "sql") continue;
    for (const match of file.text.matchAll(/\bCREATE\s+DATABASE\s+(?:IF\s+NOT\s+EXISTS\s+)?["\x60]?([A-Za-z_][\w-]*)"?/gi)) {
      const database = node("database", match[1].toLowerCase(), { props: { named: true } });
      const finding = { file, line: file.lineAt(match.index), extractor: "sql", op: "CREATE DATABASE", confidence: 0.9 };
      edge(self, database, "owns", finding);
      // A service that brings its own database also runs on it. An infrastructure repo only creates it.
      if (language) edge(self, database, "uses", finding);
      for (const other of findSql(file)) {
        if (other.access === "owns") edge(database, node("table", other.table), "contains", { ...other, file });
      }
    }
  }
  const addresses = findAddresses(files);
  for (const finding of findDatabases(files)) {
    const set = finding.named ? [] : finding.env.flatMap((variable) => addresses.databases.get(variable) ?? []);
    const [home] = new Set(set.map((database) => database.name)).size === 1 ? set : [];
    if (home) Object.assign(finding, { name: home.name, named: true });
    const { engine, named, confidence } = finding;
    edge(self, node("database", finding.name, { confidence, props: { engine, named } }), "uses", finding);
  }

  // ---------------------------------------------------------------- other services and externals
  // The target is the repo of the workspace with that name, or a placeholder until someone adds it.
  const byName = new Map();
  for (const other of knownRepos) {
    const short = other.split("/").pop();
    const normal = normalizeName(short);
    byName.set(normal, byName.has(normal) && byName.get(normal) !== short ? null : short);
  }
  // Companies often start every repo with their name, and their variables leave it out: DOCTORS_URL is acme-doctors.
  const shorts = knownRepos.map((other) => other.split("/").pop());
  const prefix = `${name.split("-")[0]}-`;
  const family = shorts.filter((short) => short.startsWith(prefix));
  if (family.length > 2 && family.length > shorts.length / 2) {
    for (const short of family) {
      const rest = normalizeName(short.slice(prefix.length));
      if (rest && !byName.has(rest)) byName.set(rest, short);
    }
  }
  for (const finding of findCalls(files)) {
    const address = addresses.services.get(finding.env)?.name;
    const normal = normalizeName(address ?? finding.target);
    if (!normal || normal === normalizeName(name)) continue;
    if (finding.external) {
      const target = finding.target.includes(".") ? finding.target : normal;
      edge(self, node("external", target, { confidence: finding.confidence }), "uses", finding, { protocol: finding.protocol });
    } else {
      const target = node("service", byName.get(normal) ?? normal, { confidence: finding.confidence });
      edge(self, target, "calls", finding, { protocol: finding.protocol });
    }
  }

  // What a deployment repo says about the rest. A service's own manifests only speak for itself.
  if (!language) {
    const said = {
      addresses: Object.fromEntries([...addresses.services].map(([variable, { name: host }]) => [variable, byName.get(normalizeName(host)) ?? normalizeName(host)])),
      databases: Object.fromEntries(addresses.databases),
    };
    Object.assign(nodes.get(repo.key).props, said);
  }

  // ---------------------------------------------------------------- queues
  for (const finding of findQueues(files)) {
    edge(self, node("topic", finding.topic, { confidence: finding.confidence }), finding.kind, finding);
  }

  // ---------------------------------------------------------------- people
  const contributions = collectPeople({ commits, reviews }).map((person) => {
    const { key } = node("person", person.key, { name: person.name, props: { is_bot: person.bot } });
    return {
      person_key: key,
      node_kind: self.kind,
      node_key: self.key,
      commits: person.commits,
      reviews: person.reviews,
      lines_changed: Math.min(person.lines, MAX_LINES),
      first_at: person.first,
      last_at: person.last,
    };
  });

  const ends = ({ src, dst, kind }) => ({ src_kind: src.kind, src_key: src.key, dst_kind: dst.kind, dst_key: dst.key, kind });
  return {
    commit_sha: commitSha,
    nodes: [...nodes.values()],
    edges: [...edges.values()].map((e) => ({
      ...ends(e),
      confidence: e.confidence,
      props: { ...e.props, ...(e.count > 1 && { findings: e.count }), ...(e.env.size > 0 && { env: [...e.env] }) },
    })),
    evidence: [...edges.values()].flatMap((e) =>
      e.evidence
        .sort((a, b) => b.confidence - a.confidence)
        .filter((one, i, all) => all.findIndex((o) => o.path === one.path && o.line_start === one.line_start) === i)
        .slice(0, EVIDENCE_PER_EDGE)
        .map(({ path, line_start, line_end, extractor, detail }) => ({ ...ends(e), path, line_start, line_end, extractor, detail })),
    ),
    contributions,
  };
}

/** The Data API takes bodies of up to 1 MiB. Evidence goes first, then the people who left long ago. */
export function fitPayload(graph, limit = 900 * 1024) {
  const fits = (candidate) => Buffer.byteLength(JSON.stringify(candidate)) <= limit;
  let fitted = graph;
  for (const max of [3, 1, 0]) {
    if (fits(fitted)) return fitted;
    const seen = new Map();
    const evidence = graph.evidence.filter((one) => {
      const id = `${one.src_key} ${one.kind} ${one.dst_key}`;
      seen.set(id, (seen.get(id) ?? 0) + 1);
      return seen.get(id) <= max;
    });
    fitted = { ...graph, evidence };
  }
  let people = graph.contributions.toSorted((a, b) => b.last_at.localeCompare(a.last_at));
  while (!fits(fitted) && people.length > 0) {
    people = people.slice(0, Math.floor(people.length / 2));
    const kept = new Set(people.map((person) => person.person_key));
    const nodes = graph.nodes.filter((node) => node.kind !== "person" || kept.has(node.key));
    fitted = { ...fitted, nodes, contributions: people };
  }
  return fitted;
}
