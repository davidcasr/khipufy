// Tables mapped by an ORM. A mapping says the service uses the table; saving calls say it writes.

const quoted = String.raw`["'\x60]([\w.$ -]+)["'\x60]`;
const MAPPINGS = [
  // C#: [Table("order", Schema = "accounting")]
  { pattern: new RegExp(String.raw`\[Table\(\s*${quoted}(?:[^\]]*?Schema\s*=\s*${quoted})?`, "g") },
  // Java and Kotlin: @Table(name = "ORDERS", schema = "sales"). JPA does not quote the name, so its case means nothing.
  { folds: true, pattern: new RegExp(String.raw`@Table\((?=[^)]*\bname\s*=\s*${quoted})(?:[^)]*\bschema\s*=\s*${quoted})?`, "g") },
  // The table between two entities, which has no class of its own.
  { folds: true, join: true, pattern: new RegExp(String.raw`@JoinTable\((?=[^)]*?\bname\s*=\s*${quoted})`, "g") },
  // Python: __tablename__ = "orders", db_table = "orders"
  { pattern: new RegExp(String.raw`\b(?:__tablename__|db_table)\s*=\s*${quoted}`, "g") },
  // Python, SQLAlchemy Core: Table("orders", metadata, ...)
  { pattern: new RegExp(String.raw`\bTable\(\s*${quoted}\s*,\s*[\w.]*meta\w*`, "gi") },
  // Ruby: self.table_name = "orders"
  { pattern: new RegExp(String.raw`\bself\.table_name\s*=\s*${quoted}`, "g") },
  // PHP: protected $table = 'orders';
  { pattern: new RegExp(String.raw`\bprotected\s+\$table\s*=\s*${quoted}`, "g") },
  // TypeScript: @Entity("orders"), pgTable("orders", sequelize tableName: "orders"
  { pattern: new RegExp(String.raw`@Entity\(\s*(?:\{[^}]*?\bname:\s*)?${quoted}(?:[^}]*?\bschema:\s*${quoted})?`, "g") },
  { pattern: new RegExp(String.raw`\b(?:pgTable|mysqlTable|sqliteTable)\(\s*${quoted}`, "g") },
  { pattern: new RegExp(String.raw`\btableName:\s*${quoted}`, "g") },
  // Go: func (Order) TableName() string { return "orders" }
  { pattern: new RegExp(String.raw`\bTableName\(\)\s*string\s*\{\s*return\s+${quoted}`, "g") },
];
const SAVES =
  /\b(SaveChanges(Async)?|ExecuteUpdate|AddRange|bulk_create|session\.add|\$this->save|insertMany)\s*\(|\.(save|saveAll|persist|merge|create|insert|upsert|update|destroy|delete)\s*\(/;
/** In Java, create() and insert() are mostly builders and collections, not a repository. */
const JVM_SAVES = /\.(save|saveAll|saveAndFlush|persist|merge|delete|deleteById|deleteAll)\s*\(|@Modifying\b/;
const QUERIES =
  /\.(findAll|findOne|findMany|findBy\w*|find|query|select|filter|objects|FirstOrDefault(Async)?|ToList(Async)?|Single(Async)?|AsNoTracking|Where)\b\s*[(.]/;

const JVM = new Set(["Java", "Kotlin"]);

/** JPQL names the class and not its table: FROM Transaction is the table of the Transaction entity. */
export function findEntities(files) {
  const entities = new Map();
  for (const file of files.filter((one) => JVM.has(one.language))) {
    for (const { pattern } of MAPPINGS.filter((mapping) => mapping.folds && !mapping.join)) {
      for (const match of file.text.matchAll(pattern)) {
        const name = /\bclass\s+(\w+)/.exec(file.text.slice(match.index))?.[1];
        if (name) entities.set(name.toLowerCase(), tableOf(match, true));
      }
    }
  }
  return entities;
}

const tableOf = ([, name, schema], folds) => {
  const table = [schema, name].filter(Boolean).join(".");
  return folds ? table.toLowerCase() : table;
};

export function findOrm(files) {
  const mappings = files
    .filter((file) => file.type === "code")
    .flatMap((file) =>
      MAPPINGS.flatMap(({ pattern, folds }) =>
        [...file.text.matchAll(pattern)].map((match) => ({
          table: tableOf(match, folds),
          file,
          line: file.lineAt(match.index),
        })),
      ),
    );
  if (mappings.length === 0) return [];

  // Only files that name a mapped file's folder would be precise; the whole service is enough here.
  const code = files.filter((file) => file.type === "code");
  const saves = code.some((file) => (JVM.has(file.language) ? JVM_SAVES : SAVES).test(file.text));
  const queries = code.some((file) => QUERIES.test(file.text));
  return mappings.flatMap(({ table, file, line }) => {
    const finding = { table, file, line, op: "mapping", extractor: "orm", via: "orm" };
    const found = [];
    if (saves) found.push({ ...finding, access: "writes", confidence: 0.85 });
    if (queries || !saves) found.push({ ...finding, access: "reads", confidence: saves ? 0.65 : 0.8 });
    return found;
  });
}
