// A small copy of the khipufy-demo org: the same repos, tables, queues and calls, a few lines each.
// People are invented handles. Dates are relative to `now`, so the tests do not age.
const DAY = 86_400_000;

const people = {
  lucia: { login: "kd-lucia", name: "Lucia Q" },
  omar: { login: "kd-omar", name: "Omar R" },
  wen: { login: "kd-wen", name: "Wen T" },
  ines: { login: "kd-ines", name: "Ines V" },
  raul: { login: "kd-raul", name: "Raul P" },
  // The legacy back office: three people who left between 2019 and 2023.
  tomas: { login: "kd-tomas", name: "Tomas G" },
  elena: { login: "kd-elena", name: "Elena M" },
  bruno: { login: "kd-bruno", name: "Bruno S" },
  bot: { login: "dependabot[bot]", name: "dependabot[bot]" },
};

/** commits("lucia", 30, 10): 30 commits by Lucia, the newest 10 days ago, one a day before that. */
function commits(now, who, count, newestDaysAgo) {
  const person = people[who];
  return Array.from({ length: count }, (_, i) => ({
    name: person.name,
    email: `${person.login}@users.noreply.github.com`,
    login: person.login,
    date: new Date(now - (newestDaysAgo + i) * DAY).toISOString(),
    additions: 10,
    deletions: 2,
  }));
}

export function demoOrg(now = Date.now()) {
  const history = (...parts) =>
    parts.flatMap(([who, count, ago]) => commits(now, who, count, ago)).sort((a, b) => b.date.localeCompare(a.date));
  return [
    {
      name: "platform-infra",
      files: {
        "src/postgresql/init.sql": `CREATE DATABASE otel;
CREATE TABLE accounting."order" (order_id text primary key);
CREATE TABLE accounting.orderitem (order_id text, product_id text);
CREATE TABLE accounting.shipping (order_id text, tracking_id text);
CREATE TABLE catalog.products (id text primary key, name text, price_units int);`,
      },
      commits: history(["raul", 12, 20], ["omar", 3, 40]),
    },
    {
      name: "accounting",
      files: {
        "src/Entities.cs": `[Table("order", Schema = "accounting")]
public class OrderEntity {}
[Table("orderitem", Schema = "accounting")]
public class OrderItemEntity {}
[Table("shipping", Schema = "accounting")]
public class ShippingEntity {}`,
        "src/Consumer.cs": `var topic = "orders";
using var consumer = new ConsumerBuilder<string, byte[]>(config).Build();
consumer.Subscribe(topic);
db.Add(order); db.SaveChanges();`,
      },
      commits: history(["lucia", 40, 5], ["omar", 15, 12], ["bot", 20, 1]),
      reviews: [{ login: "kd-omar", date: new Date(now - 3 * DAY).toISOString() }],
    },
    {
      name: "checkout",
      files: {
        "main.go": `cart := pb.NewCartServiceClient(conn)
catalog := pb.NewProductCatalogServiceClient(conn)
payment := pb.NewPaymentServiceClient(conn)
mustMapEnv(&svc.shippingSvcAddr, os.Getenv("SHIPPING_ADDR"))
producer, err := sarama.NewAsyncProducer(brokers, config)
msg := &sarama.ProducerMessage{Topic: "orders", Value: sarama.ByteEncoder(payload)}`,
      },
      commits: history(["omar", 30, 8], ["wen", 28, 15], ["lucia", 5, 30]),
    },
    {
      name: "product-catalog",
      files: {
        "main.go": `rows, err := db.Query("SELECT id, name, price_units FROM catalog.products WHERE id = $1", id)`,
      },
      commits: history(["wen", 50, 3]),
    },
    {
      name: "payment",
      files: {
        "charge.js": `const res = await fetch("https://api.stripe.com/v1/charges", { method: "POST" });`,
      },
      commits: history(["ines", 20, 4], ["omar", 18, 6]),
    },
    {
      name: "cart",
      files: {
        "src/Store.cs": `var redis = ConnectionMultiplexer.Connect(Environment.GetEnvironmentVariable("VALKEY_ADDR"));`,
      },
      commits: history(["ines", 25, 10], ["wen", 20, 9]),
    },
    {
      name: "shipping",
      files: {
        "src/main.rs": `let quote = reqwest::Client::new().post(env::var("QUOTE_ADDR")?).send().await?;`,
      },
      commits: history(["raul", 15, 2], ["ines", 14, 7]),
    },
    {
      name: "fraud-detection",
      files: {
        "src/main.kt": `val topic: String = System.getenv("KAFKA_TOPIC") ?: "orders"
val consumer = KafkaConsumer<String, ByteArray>(props)
consumer.subscribe(listOf(topic))`,
      },
      // One person, still active: bus factor 1.
      commits: history(["raul", 22, 30]),
    },
    {
      name: "legacy-backoffice",
      files: {
        "lib/db.php": `<?php $db = pg_connect(getenv("DATABASE_URL"));`,
        "reports/orders.php": `<?php
$rows = pg_query($db, 'SELECT o.order_id FROM accounting."order" o JOIN accounting.orderitem i ON i.order_id = o.order_id JOIN accounting.shipping s ON s.order_id = o.order_id');`,
        "admin/orders.php": `<?php
pg_query($db, "UPDATE accounting.\\"order\\" SET status = 'cancelled' WHERE order_id = $1");`,
        "admin/products.php": `<?php
pg_query($db, "UPDATE catalog.products SET price_units = $1 WHERE id = $2");
$list = pg_query($db, "SELECT id, name FROM catalog.products");`,
      },
      // Everyone left: the main author stopped in 2023.
      commits: history(["tomas", 120, 3 * 365], ["elena", 20, 4 * 365], ["bruno", 8, 5 * 365]),
    },
  ];
}

export const DEMO_ORG = "khipufy-demo";
