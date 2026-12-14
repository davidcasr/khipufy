// How a service reaches the rest: other services, outside APIs, queues and databases.

/** Service names are compared without the endings people add or drop: payments-svc is payments. */
export function normalizeName(name) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[_\s]+/g, "-")
    .replace(/(-(service|svc|srv|server|api|app|backend))+$/, "");
}

// ------------------------------------------------------------------ other services
const ENV_ADDRESS = /\b([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*?)_(?:SERVICE_|SVC_|API_)?(?:ADDR|ADDRESS|URL|URI|HOST|HOSTNAME|ENDPOINT|BASE_URL|BASE_URI|TARGET)\b/g;
/** Addresses of the platform, or of the service itself, not of another service. */
const NOT_SERVICES =
  /^(NEXT|VITE|REACT|PUBLIC|APP|API|BASE|SITE|WEB|SERVER|SERVICE|HOST|LISTEN|BIND|LOCAL|PROXY|HTTPS?|NO|CALLBACK|REDIRECT|WEBHOOK|IMAGE|LOGO|ICON|AVATAR|ASSETS?|CDN|STATIC|LOG|LOGIN|LOGOUT|RETURN|CLUSTER|POD|NODE|REMOTE|CLIENT|USER(?=_)|VIRTUAL|EMAIL_FROM|VERCEL|NETLIFY|RAILWAY|RENDER|HEROKU)(_|$)|_(FROM|SENDER|REPLY_TO)$|(^|_)(REDIRECT|CALLBACK|OTEL|OTLP|OPAMP|TELEMETRY|JAEGER|ZIPKIN|PROMETHEUS|SENTRY|DATADOG|TRACES?|METRICS|COLLECTOR|EXPORTER|PROFILING)(_|$)/;
const DATA_STORES = /(^|_)(DB|DATABASE|DATASOURCE|POSTGRES(QL)?|PG|MYSQL|MARIADB|MONGO(DB)?|SQL|JDBC|PDO|DSN|REDIS|VALKEY|MEMCACHED?|KAFKA|RABBIT(MQ)?|AMQP|NATS|SQS|SNS|QUEUE|BROKER|CACHE|ELASTIC(SEARCH)?|OPENSEARCH)(_|$)/;
const KNOWN_EXTERNALS =
  /^(stripe|paypal|adyen|braintree|twilio|sendgrid|mailgun|slack|github|gitlab|google|aws|azure|openai|anthropic|auth0|okta|salesforce|hubspot|segment|algolia|shopify|flagd|launchdarkly|llm|supabase|firebase|resend|postmark|cloudflare|r2|s3|clerk|intercom|zendesk)$/;
const HTTP_CLIENT =
  /\b(fetch|axios|got|superagent|request|urlopen|httpx|aiohttp|awc|curl_init|curl_setopt|file_get_contents|reqwest|RestTemplate|RestClient|WebClient|HttpClient|OkHttpClient|Faraday|HTTParty|GuzzleHttp|Guzzle)\b|\brequests\.(get|post|put|patch|delete)\b|\bhttp\.(Get|Post|NewRequest(WithContext)?|request|get)\b|\bNet::HTTP\b|\bhttp[cC]lient\b|\bclient\.(get|post|put|patch|delete)\s*\(/;
const GRPC_CLIENT = [
  // new CartServiceClient(, pb.NewCartServiceClient(
  /\b(?:new\s+|\w+\.)(?:New)?([A-Z]\w*?)Service(?:Blocking|Coroutine|Grpc)?Client\s*\(/g,
  // CartServiceStub(channel), CartServiceGrpc.newBlockingStub(, CartService::NewStub(
  /\b([A-Z]\w*?)Service(?:Blocking|Future|Coroutine)?Stub\s*\(/g,
  /\b([A-Z]\w*?)ServiceGrpc\.new\w*Stub\b/g,
  /\b([A-Z]\w*?)Service::NewStub\b/g,
  /\b([A-Z]\w*?)ServiceClient::(?:new|connect|with_\w+)\b/g,
];
/** Outside systems reached through their own library, which hides the address. */
const SDKS = [
  ["flagd", /\bFlagd(?:Web)?Provider\b|\bflagd\.NewProvider\b|\bFlagd::Provider\b/g],
  ["launchdarkly", /\bLDClient\b|\bld\.MakeClient\b/g],
  ["stripe", /\bnew Stripe\(|\bStripeClient\b|\b[sS]tripe\.(?:api_key|apiKey|Key)\b/g],
  ["twilio", /\bnew Twilio\(|\btwilio\.rest\b|\bTwilio\.init\b/g],
  ["sendgrid", /\bSendGridAPIClient\b|\bSendGridClient\b|@sendgrid\/mail|\bsendgrid\.NewSendClient\b/g],
  ["openai", /\bnew OpenAI\(|\bopenai\.OpenAI\(|\bOpenAIClient\b/g],
];
const IMPORT_LINE = /^\s*(import|using|use|require|from)\b|\brequire\(/;
/** An nginx proxy names the service in its configuration. */
const PROXY_PASS = /\b(?:proxy|grpc|fastcgi)_pass\s+(?:\w+:\/\/)?(?!\w+:\/\/)([a-z][a-z0-9-]*)(?=[:/;])/g;
/** Spring Cloud Gateway: uri: lb://orders-service. */
const BALANCED = /\blb:\/\/([a-z][a-z0-9-]*)/gi;
/** The service by its name in a registry: getInstances("orders-service"), @FeignClient(name = "orders-service"). */
const REGISTRY = /(?:\bgetInstances\(\s*|@FeignClient\(\s*(?:(?:name|value)\s*=\s*)?)"([a-zA-Z][\w-]*)"/g;
/** Reading an address from the environment, with the default next to it. */
const ENV_READ = /getenv|environ|process\.env|env::var|System\.getenv|ENV\.fetch|ENV\[/;
const TELEMETRY = /OTEL|OTLP|JAEGER|ZIPKIN|SENTRY|DATADOG|PROMETHEUS|TRACES?_|METRICS/i;
const URL_TEXT = /^https?:\/\/([a-z0-9.-]+)(?::\d+)?(\/|$)/i;

const lineText = (file, position, around = 0) => {
  const lines = file.text.split("\n");
  const line = file.lineAt(position) - 1;
  return lines.slice(Math.max(0, line - around), line + around + 1).join("\n");
};

export function findCalls(files) {
  const found = [];
  for (const file of files) {
    if (file.type !== "code" && file.type !== "config") continue;
    const http = HTTP_CLIENT.test(file.text);
    const add = (position, finding) => found.push({ file, line: file.lineAt(position), ...finding });

    for (const pattern of GRPC_CLIENT) {
      for (const match of file.text.matchAll(pattern)) {
        if (/^(Health|Reflection)$/.test(match[1])) continue;
        add(match.index, { target: match[1], protocol: "grpc", extractor: "grpc", confidence: 0.9 });
      }
    }

    for (const match of file.text.matchAll(ENV_ADDRESS)) {
      const name = match[1];
      if (NOT_SERVICES.test(name) || DATA_STORES.test(name)) continue;
      // In code, a name is an address only when it is read from the environment.
      const context = lineText(file, match.index);
      const read = file.type === "config" || /env|config|\$\{/i.test(context) || /^[\s{,]*\w+\s*(=|,|\})/.test(context);
      if (!read) continue;
      add(match.index, {
        target: name.replace(/_(SERVICE|SVC|API)$/, ""),
        env: match[0],
        external: KNOWN_EXTERNALS.test(name.toLowerCase().split("_")[0]),
        protocol: http ? "http" : null,
        extractor: http ? "http-client" : "env",
        confidence: http ? 0.85 : 0.75,
      });
    }

    for (const pattern of file.type === "config" ? [PROXY_PASS, BALANCED] : [REGISTRY, BALANCED]) {
      for (const match of file.text.matchAll(pattern)) {
        if (match[1] === "localhost" || match[1] === "unix") continue;
        add(match.index, { target: match[1], protocol: "http", extractor: "route", confidence: 0.85 });
      }
    }
    if (file.type !== "code") continue;
    for (const [target, pattern] of SDKS) {
      const uses = [...file.text.matchAll(pattern)];
      const use = uses.find((match) => !IMPORT_LINE.test(lineText(file, match.index))) ?? uses[0];
      if (use) add(use.index, { target, external: true, protocol: null, extractor: "sdk", confidence: 0.85 });
    }
    for (const string of file.strings) {
      const host = URL_TEXT.exec(string.value)?.[1].toLowerCase();
      if (!host) continue;
      const line = lineText(file, string.start);
      const fromEnv = http && ENV_READ.test(line) && !TELEMETRY.test(line);
      const internal = !host.includes(".") || /\.(svc|local|internal)(\.|$)/.test(host);
      const close = fromEnv || HTTP_CLIENT.test(lineText(file, string.start, 2));
      // Far from the client, only a name without a domain can be another service of the company.
      if (!close && !(internal && http && !TELEMETRY.test(line))) continue;
      if (/^(localhost|127\.|0\.0\.0\.0|host\.docker)|(^|\.)(example\.(com|org|net)|example|test|invalid|w3\.org|schemas\.\w+\.org)$/.test(host)) continue;
      add(string.start, {
        target: internal ? host.split(".")[0] : host,
        external: !internal,
        protocol: "http",
        extractor: "http-client",
        confidence: close ? 0.85 : 0.75,
      });
    }
  }
  return found;
}

// ------------------------------------------------------------------ addresses set by a deployment
/** NAME: value, - NAME=value, and the two lines of Kubernetes: name: NAME, value: value. */
const SETTINGS = [
  /^[ \t]*(?:-[ \t]*)?["']?([A-Z][A-Z0-9_]+)["']?[ \t]*[:=][ \t]*["']?([^\s"']+)/gm,
  /\bname:[ \t]*["']?([A-Z][A-Z0-9_]+)["']?[ \t]*\r?\n[ \t]*value:[ \t]*["']?([^\s"']+)/g,
];
const DATABASE_URL = /^(?:jdbc:)?(postgres(?:ql)?|mysql|mariadb|mongodb|sqlserver)(?:\+\w+)?:\/\/[^/]+\/([A-Za-z_][\w-]*)/;
const HOST = /^(?:https?:\/\/)?([a-z][a-z0-9-]*)(?:\.[a-z0-9.-]+)?(?::\d+)?(?:\/.*)?$/;

/**
 * What each environment variable points at, such as BALANCES_API_ADDR > balancereader. The code only has
 * the name of the variable, which is often not the name of the service. A variable with two values says
 * nothing, so it is left out. Only hosts and database names are read: never users or passwords.
 */
export function findAddresses(files) {
  const services = new Map();
  const databases = new Map();
  const set = (map, name, value) => map.set(name, map.has(name) && map.get(name)?.name !== value.name ? null : value);
  for (const file of files.filter((one) => one.type === "deploy")) {
    for (const pattern of SETTINGS) {
      for (const [, name, value] of file.text.matchAll(pattern)) {
        const database = DATABASE_URL.exec(value);
        if (database) {
          set(databases, name, { name: database[2].toLowerCase(), engine: database[1].replace(/^postgres$/, "postgresql") });
          continue;
        }
        const host = HOST.exec(value)?.[1];
        if (!host || host === "localhost" || !isServiceAddress(name)) continue;
        set(services, name, { name: host });
      }
    }
  }
  const known = (map) => new Map([...map].filter(([, value]) => value));
  return { services: known(services), databases: known(databases) };
}

function isServiceAddress(variable) {
  const [match] = variable.matchAll(ENV_ADDRESS);
  return match?.[0] === variable && !NOT_SERVICES.test(match[1]) && !DATA_STORES.test(match[1]);
}

// ------------------------------------------------------------------ queues
const PRODUCER =
  /\b(KafkaProducer|KafkaTemplate|ProducerBuilder|ProducerMessage|ProducerRecord|New(Async|Sync)Producer|IProducer|FutureProducer|SendMessage(Batch)?(Command|Request)|PublishCommand|basic_publish|basicPublish|sendToQueue|RabbitTemplate)\b|\.Publish(?:WithContext)?\(\s*(?:\w+,\s*)?"[^"]*",\s*"|\bproducer\.(send|produce)\b|\.(send_message|send_messages|publish_message)\s*\(/;
const CONSUMER =
  /\b(KafkaConsumer|KafkaListener|ConsumerBuilder|IConsumer|New(ConsumerGroup|Consumer)|StreamConsumer|RabbitListener|SqsListener|ReceiveMessage(Command|Request)|basic_consume|basicConsume)\b|\.Consume\(\s*"[^"]+",\s*"|\bconsumer\.(run|subscribe|poll)\b|\.(receive_message|receive_messages)\s*\(/;
const TOPIC_NAME = /^[A-Za-z][\w.-]{1,80}$/;
const TOPICS = [
  // topic: "orders", TOPIC = 'orders', topics = {"orders"}
  /\b\w*(?:topic|queue|routing_?key)(?:_?names?)?s?\b["'\x60]?\s*(?::|=|=>|\()\s*[[{(]?\s*["'\x60]([^"'\x60\n]+)["'\x60]/gi,
  // Go and AMQP: ch.Consume("orders", "", ...), ch.Publish("exchange", "orders", ...)
  /\.(?:Consume|QueueDeclare)\(\s*"([^"\n]+)"/g,
  /\.Publish(?:WithContext)?\(\s*(?:\w+,\s*)?"[^"\n]*",\s*"([^"\n]+)"/g,
  // subscribe("orders"), basic_publish(..., routing_key="orders"), ProducerRecord<>("orders"
  /\b(?:subscribe|KafkaListener|RabbitListener|SqsListener|ProducerRecord(?:<[^>]*>)?|sendToQueue|routing_key\s*=|queue_declare)\s*\(?\s*[[{(]?\s*(?:listOf\(|Arrays\.asList\()?\s*["'\x60]([^"'\x60\n]+)["'\x60]/g,
];

function topicsIn(file) {
  const topics = [];
  const add = (name, position) => {
    if (TOPIC_NAME.test(name) && !/^(messaging|true|false|null)\b|topic$|queue$/i.test(name)) topics.push({ name, line: file.lineAt(position) });
  };
  for (const pattern of TOPICS) for (const match of file.text.matchAll(pattern)) add(match[1], match.index);
  // getenv("KAFKA_TOPIC") with its default value close by: ?? "orders", or return "orders".
  file.strings.forEach((string, i) => {
    if (!/^[A-Z_]*(TOPIC|QUEUE)(_NAME)?$/.test(string.value)) return;
    const fallback = file.strings.slice(i + 1, i + 4).find((next) => next.value && next.start - string.end < 200);
    if (fallback) add(fallback.value, fallback.start);
  });
  return topics;
}

export function findQueues(files) {
  const code = files.filter((file) => file.type === "code");
  const publishes = code.filter((file) => PRODUCER.test(file.text));
  const consumes = code.filter((file) => CONSUMER.test(file.text));
  if (publishes.length + consumes.length === 0) return [];
  return files
    .filter((file) => file.type === "code" || file.type === "config")
    .flatMap((file) =>
      topicsIn(file).flatMap(({ name, line }) => {
        // The topic's own file says the direction; a shared constant takes every one the repo has.
        const own = [publishes.includes(file) && "publishes", consumes.includes(file) && "consumes"].filter(Boolean);
        const kinds = own.length ? own : [publishes.length && "publishes", consumes.length && "consumes"].filter(Boolean);
        return kinds.map((kind) => ({
          topic: name,
          kind,
          file,
          line,
          extractor: "queue",
          confidence: own.length ? 0.9 : kinds.length === 1 ? 0.85 : 0.65,
        }));
      }),
    );
}

// ------------------------------------------------------------------ databases
const ENGINES = [
  ["postgresql", /\bpostgres(ql)?:\/\/|\bjdbc:postgresql:|\bpg_p?connect\s*\(|\bpgsql:host=|\bUseNpgsql\b|\bpsycopg2?\b|\bpgxpool\b|\bsql\.Open\(\s*"(postgres|pgx)"|\blib\/pq\b|\bPostgreSQL\w*Dialect\b|\borg\.postgresql\.Driver\b|\bspring\.jpa\.database\s*=\s*postgresql\b|\bnew (Pool|Client)\(/],
  ["mysql", /\bmysql:\/\/|\bjdbc:(mysql|mariadb):|\bmysqli?_connect\s*\(|\bmysql:host=|\bpymysql\b|\bUseMySql\b|\bMySQL\w*Dialect\b|\bcom\.mysql\.(cj\.)?jdbc\b|\bsql\.Open\(\s*"mysql"/],
  ["mongodb", /\bmongodb(\+srv)?:\/\/|\bMongoClient\b|\bmongoose\.connect\b/],
  ["sqlserver", /\bjdbc:sqlserver:|\bUseSqlServer\b|\bsqlsrv_connect\b/],
  ["redis", /\brediss?:\/\/|\bConnectionMultiplexer\b|\bredis\.(createClient|NewClient|Redis)\b|\bRedisClient\b|\bfrom redis import\b|\bREDIS_(ADDR|URL|HOST)\b/],
  ["valkey", /\bvalkey:\/\/|\bVALKEY_(ADDR|URL|HOST)\b/],
];
const CONNECTION_ENV = /\b(DB|DATABASE|POSTGRES(QL)?|PG|MYSQL)_(CONNECTION_STRING|CONNECTION|URL|URI|DSN|HOST|ADDR)\b/;
const DATABASE_NAME = [
  /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^/\s"'\x60]+\/([A-Za-z_][\w-]*)/,
  /\bjdbc:\w+:\/\/[^/\s"'\x60]+\/([A-Za-z_][\w-]*)/,
  /\b(?:dbname|Database|Initial Catalog)\s*=\s*([A-Za-z_][\w-]*)/i,
  /\b\$?DB_(?:NAME|DATABASE)\b['"]?\s*(?:=|:|=>|,)\s*['"]([A-Za-z_][\w-]*)['"]/i,
];
const PASSWORD = /\b(\$?\w*(password|passwd|pwd|pass|clave)\w*)\b['"\]]?\s*(=|:|=>)\s*['"]?[^\s'"$]{6,}|:\/\/[^:/\s"'\x60]+:[^@$\s"'\x60]+@/i;

/** Variables that hold the connection to a database: DATABASE_URL, ACCOUNTS_DB_URI. */
const CONNECTION_VARIABLE = /\b(?:[A-Z][A-Z0-9]*_)*(?:DB|DATABASE|DATASOURCE|POSTGRES(?:QL)?|PG|MYSQL|SQL)_(?:CONNECTION_STRING|CONNECTION|URL|URI|DSN)\b/g;

function connectionVariables(files) {
  const read = files.filter((file) => file.type === "code" || file.type === "config");
  const names = new Set(read.flatMap((file) => file.text.match(CONNECTION_VARIABLE) ?? []));
  // Spring reads this one by itself, so the code never names it.
  if (names.size === 0 && read.some((file) => /\bspring\.(jpa|datasource)\b/.test(file.text))) names.add("SPRING_DATASOURCE_URL");
  return [...names];
}

export function findDatabases(files) {
  const found = [];
  const env = connectionVariables(files);
  for (const file of files) {
    if (file.type !== "code" && file.type !== "config" && file.type !== "shell") continue;
    for (const [engine, pattern] of ENGINES) {
      const match = pattern.exec(file.text);
      if (!match) continue;
      // "new Pool(" and friends exist outside of databases too.
      if (/^new /.test(match[0]) && !/\bfrom ["']pg["']|require\(["']pg["']\)/.test(file.text)) continue;
      // The name in a file with two engines is never the one of Redis, which has none.
      const name = !/^(redis|valkey)$/.test(engine) && DATABASE_NAME.map((p) => p.exec(file.text)?.[1]).find(Boolean);
      found.push({
        name: name || engine,
        named: Boolean(name),
        engine,
        env: name || /^(redis|valkey)$/.test(engine) ? [] : env,
        file,
        line: file.lineAt(match.index),
        extractor: "connection",
        confidence: name ? 0.95 : 0.7,
        // Only the fact is kept, never the value.
        hardcodedPassword: PASSWORD.test(file.text) || undefined,
      });
    }
  }
  // Valkey speaks the Redis protocol, so its services use Redis clients.
  if (found.some((f) => f.engine === "valkey")) return found.filter((f) => f.engine !== "redis");
  if (found.length === 0) {
    const file = files.find((f) => f.type === "code" && CONNECTION_ENV.test(f.text));
    if (file) {
      const line = file.lineAt(CONNECTION_ENV.exec(file.text).index);
      found.push({ name: "sql", named: false, engine: "sql", env, file, line, extractor: "connection", confidence: 0.55 });
    }
  }
  return found;
}
