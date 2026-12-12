// Tables mapped by an ORM. A mapping says the service uses the table; saving calls say it writes.

const quoted = String.raw`["'\x60]([\w.$ -]+)["'\x60]`;
const MAPPINGS = [
  // C#: [Table("order", Schema = "accounting")]
  { pattern: new RegExp(String.raw`\[Table\(\s*${quoted}(?:[^\]]*?Schema\s*=\s*${quoted})?`, "g") },
  // Java and Kotlin: @Table(name = "orders", schema = "sales")
  { pattern: new RegExp(String.raw`@Table\((?=[^)]*\bname\s*=\s*${quoted})(?:[^)]*\bschema\s*=\s*${quoted})?`, "g") },
  // Python: __tablename__ = "orders", db_table = "orders"
  { pattern: new RegExp(String.raw`\b(?:__tablename__|db_table)\s*=\s*${quoted}`, "g") },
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
const QUERIES =
  /\.(findAll|findOne|findMany|findBy\w*|find|query|select|filter|objects|FirstOrDefault(Async)?|ToList(Async)?|Single(Async)?|AsNoTracking|Where)\b\s*[(.]/;

export function findOrm(files) {
  const mappings = files
    .filter((file) => file.type === "code")
    .flatMap((file) =>
      MAPPINGS.flatMap(({ pattern }) =>
        [...file.text.matchAll(pattern)].map((match) => ({
          table: [match[2], match[1]].filter(Boolean).join("."),
          file,
          line: file.lineAt(match.index),
        })),
      ),
    );
  if (mappings.length === 0) return [];

  // Only files that name a mapped file's folder would be precise; the whole service is enough here.
  const code = files.filter((file) => file.type === "code");
  const saves = code.some((file) => SAVES.test(file.text));
  const queries = code.some((file) => QUERIES.test(file.text));
  return mappings.flatMap(({ table, file, line }) => {
    const finding = { table, file, line, op: "mapping", extractor: "orm", via: "orm" };
    const found = [];
    if (saves) found.push({ ...finding, access: "writes", confidence: 0.85 });
    if (queries || !saves) found.push({ ...finding, access: "reads", confidence: saves ? 0.65 : 0.8 });
    return found;
  });
}
