// Scans a cloned repo from disk. Same rules as the Lambda: used by the tests and to seed the demo.
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { classify, MAX_FILE_BYTES, scanRepo } from "./scanner/index.mjs";

const git = (folder, ...args) =>
  execFileSync("git", ["-C", folder, "-c", "core.quotepath=off", ...args], { encoding: "utf8", maxBuffer: 1 << 28 });

/** The files the rules read, as the Lambda keeps them. */
export const listFiles = (folder) =>
  git(folder, "ls-files", "-z")
    .split("\0")
    .filter((path) => path && classify(path) && statSync(join(folder, path)).size <= MAX_FILE_BYTES);

/** @param {string} [skipAuthor] author whose commits are not work on the code, such as whoever published a copy */
export function scanFolder(folder, fullName, knownRepos, skipAuthor) {
  const files = listFiles(folder).map((path) => ({ path, text: readFileSync(join(folder, path), "utf8") }));
  const commits = git(folder, "log", "--no-merges", "--numstat", "--format=%x01%an%x00%ae%x00%aI")
    .split("\x01")
    .slice(1)
    .map((entry) => {
      const [header, ...stats] = entry.split("\n");
      const [name, email, date] = header.split("\0");
      const sum = (column) => stats.reduce((total, line) => total + (Number(line.split("\t")[column]) || 0), 0);
      return { name, email, login: null, date, additions: sum(0), deletions: sum(1) };
    })
    .filter((commit) => commit.name !== skipAuthor);
  return scanRepo({ fullName, commitSha: git(folder, "rev-parse", "HEAD").trim(), files, commits, knownRepos });
}
