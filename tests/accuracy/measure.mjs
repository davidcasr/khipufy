// How often the scanner is right. It scans the demo repositories, saves them with the real migrations
// in a throwaway database and compares the graph that people see with connections labeled by hand.
//   DATABASE_URL=postgres://… npm run measure [-- --list] [-- <folder with the repos>...]
// Without folders it clones them from GitHub. --list names every miss and every wrong connection.
// It fails under 90% of precision in the two demos, so a change of rules cannot lower it unnoticed.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scanFolder } from "../../functions/src/local.mjs";
import { createDatabase } from "../support/db.mjs";
import astronomyShop from "./astronomy-shop.mjs";
import eshop from "./eshop-microservices.mjs";
import riverBank from "./river-bank.mjs";
import robotShop from "./robot-shop.mjs";
import latest from "./voting-app-and-petclinic.mjs";

const GOAL = 0.9;
/** Whoever published the copies: their commits only add the license. */
const PUBLISHER = "Khipufy Demo";
const TYPES = {
  reads: "Table reads",
  writes: "Table writes",
  grpc: "gRPC calls",
  http: "HTTP calls",
  publishes: "Queue producers",
  consumes: "Queue consumers",
  databases: "Databases used",
  externals: "External systems",
};

const args = process.argv.slice(2);
const list = args.includes("--list");
const folders = args.filter((arg) => !arg.startsWith("--"));
let clones;

function folderOf({ org, upstream }, repo) {
  const inFolders = (name) => folders.map((folder) => join(folder, name)).find((path) => existsSync(join(path, ".git")));
  // Two systems can have a repository called cart, so an upstream is looked up by its own name.
  const local = inFolders(upstream ? org : repo);
  if (local && !upstream) return local;
  clones ??= mkdtempSync(join(tmpdir(), "khipufy-measure-"));
  if (upstream) {
    const base = local ?? join(clones, org);
    if (!existsSync(base)) {
      execFileSync("git", ["clone", "--quiet", upstream.url, base]);
      execFileSync("git", ["-C", base, "checkout", "--quiet", upstream.commit]);
    }
    return join(base, upstream.folder?.(repo) ?? repo);
  }
  const target = join(clones, repo);
  execFileSync("git", ["clone", "--quiet", `https://github.com/${org}/${repo}.git`, target]);
  return target;
}

async function scan(db, truth) {
  const [{ id: workspace }] = await db.query(
    "insert into workspaces (name, slug, max_repos) values ($1, $2, 50) returning id",
    [truth.name, truth.name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/-$/, "")],
  );
  const known = truth.repos.map((repo) => `${truth.org}/${repo}`);
  for (const repo of truth.repos) {
    const graph = scanFolder(folderOf(truth, repo), `${truth.org}/${repo}`, known, PUBLISHER);
    const [{ id }] = await db.query("insert into repos (workspace_id, full_name) values ($1, $2) returning id", [workspace, `${truth.org}/${repo}`]);
    const [run] = await db.query("insert into scans (workspace_id, repo_id, status) values ($1, $2, 'running') returning id", [workspace, id]);
    await db.query("select apply_scan($1, $2)", [run.id, graph]);
  }
  return workspace;
}

async function measure(db, truth, workspace) {
  const edges = await db.query(
    `select s.name as src, d.name as dst, d.kind as dst_kind, e.kind, e.props->>'protocol' as protocol
     from edges e join nodes s on s.id = e.src_id join nodes d on d.id = e.dst_id where e.workspace_id = $1`,
    [workspace],
  );
  const labeled = (type, { src, dst }) => Boolean(truth[type][src]?.includes(dst));
  const typeOf = (edge) => {
    if (edge.kind === "uses") return edge.dst_kind === "database" ? "databases" : "externals";
    // The protocol is not always known. A call that exists counts as the type it was labeled with.
    if (edge.kind === "calls") return ["grpc", "http"].find((type) => labeled(type, edge)) ?? (edge.protocol === "grpc" ? "grpc" : "http");
    return edge.kind in TYPES ? edge.kind : null;
  };
  const rows = Object.entries(TYPES).map(([type, title]) => {
    const found = edges.filter((edge) => typeOf(edge) === type);
    const expected = Object.entries(truth[type]).flatMap(([src, all]) => all.map((dst) => ({ src, dst })));
    const name = ({ src, dst }) => `${src} > ${dst}`;
    const names = new Set(found.map(name));
    const wrong = found.filter((edge) => !labeled(type, edge)).map(name);
    const missed = expected.map(name).filter((one) => !names.has(one));
    return { title, right: found.length - wrong.length, wrong, missed };
  });

  const owners = await db.query(
    `select distinct on (t.id) t.name as table, s.name as owner from edges e
     join nodes t on t.id = e.dst_id join nodes s on s.id = e.src_id and s.kind <> 'database'
     where e.workspace_id = $1 and e.kind = 'owns' and t.kind = 'table' order by t.id, e.confidence desc`,
    [workspace],
  );
  const ownerOf = Object.fromEntries(owners.map((row) => [row.table, row.owner]));
  const wrongOwners = Object.entries(truth.owners).filter(([table, owner]) => ownerOf[table] !== owner);

  const experts = await db.query(
    `select n.name as repo, p.name as person, row_number() over (partition by n.id order by x.score desc, p.name)::int as place
     from expertise x join nodes n on n.id = x.node_id join nodes p on p.id = x.person_id where x.workspace_id = $1`,
    [workspace],
  );
  const within = (places) =>
    Object.entries(truth.experts).filter(([repo, names]) =>
      experts.some((one) => one.repo === repo && one.place <= places && names.includes(one.person)),
    );
  return { rows, ownerOf, wrongOwners, owners: Object.keys(truth.owners).length, first: within(1), three: within(3), repos: Object.keys(truth.experts) };
}

const percent = (part, whole) => (whole === 0 ? "—" : `${((100 * part) / whole).toFixed(0)}%`);
const total = (rows) => rows.reduce((sum, { right, wrong, missed }) => ({ right: sum.right + right, wrong: sum.wrong + wrong.length, missed: sum.missed + missed.length }), { right: 0, wrong: 0, missed: 0 });

/** One table per group. Voting App and PetClinic are two small systems counted together. */
const GROUPS = [
  { title: "Astronomy Shop", systems: [astronomyShop], held: true },
  { title: "River Bank", systems: [riverBank], held: true },
  { title: "Robot Shop", systems: [robotShop] },
  { title: "Voting App and Spring PetClinic", systems: latest },
  // Held out: never used to change the rules, and not held to the 90% goal. See its file.
  { title: "AspnetRun eShop (held out)", systems: [eshop] },
];

const db = await createDatabase();
try {
  for (const { title, systems, held } of GROUPS) {
    const results = [];
    for (const truth of systems) results.push(await measure(db, truth, await scan(db, truth)));
    const count = (read) => results.reduce((sum, result) => sum + read(result), 0);
    const rows = Object.values(TYPES).map((type, i) => ({
      title: type,
      right: count(({ rows }) => rows[i].right),
      wrong: results.flatMap(({ rows }) => rows[i].wrong),
      missed: results.flatMap(({ rows }) => rows[i].missed),
    }));
    const sum = total(rows);
    console.log(`\n### ${title}\n\n| Connection | Right | Wrong | Missed | Precision | Coverage |\n| --- | --- | --- | --- | --- | --- |`);
    for (const { title, right, wrong, missed } of [...rows.map((row) => ({ ...row, wrong: row.wrong.length, missed: row.missed.length })), { title: "**All**", ...sum }]) {
      if (right + wrong + missed === 0) continue;
      console.log(`| ${title} | ${right} | ${wrong} | ${missed} | ${percent(right, right + wrong)} | ${percent(right, right + missed)} |`);
    }
    const owners = count((result) => result.owners);
    const repos = count((result) => result.repos.length);
    console.log(`\nOwner of each table: ${owners - count((result) => result.wrongOwners.length)} of ${owners}.`);
    if (repos > 0) console.log(`Expert of each repository: first place ${count((result) => result.first.length)} of ${repos}, among the first three ${count((result) => result.three.length)} of ${repos}.`);
    if (list) {
      for (const { title, wrong, missed } of rows) {
        for (const one of wrong) console.log(`  wrong   ${title}: ${one}`);
        for (const one of missed) console.log(`  missed  ${title}: ${one}`);
      }
      for (const result of results) {
        for (const [table, owner] of result.wrongOwners) console.log(`  owner   ${table}: ${result.ownerOf[table] ?? "nobody"}, expected ${owner}`);
        for (const repo of result.repos.filter((name) => !result.first.some(([first]) => first === name))) console.log(`  expert  ${repo}`);
      }
    }
    if (held && sum.right / (sum.right + sum.wrong) < GOAL) process.exitCode = 1;
  }
} finally {
  await db.drop();
  if (clones) rmSync(clones, { recursive: true, force: true });
}
