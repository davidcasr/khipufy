// The latest systems added. Labeled by hand before their first run, where the rules got 81% of precision
// and 58% of coverage: that is what to expect from code nobody has seen, not what they get today, because
// the rules were improved afterwards. To know it again, label another system first and note its first run.
// Not labeled, on purpose: load generators and telemetry.
const votingApp = {
  name: "Voting App",
  org: "voting-app",
  upstream: { url: "https://github.com/dockersamples/example-voting-app.git", commit: "63e9150ca17af4ed05880d4245e486481f73fcb4" },
  repos: ["result", "vote", "worker"],
  reads: { result: ["votes"] },
  writes: { worker: ["votes"] },
  grpc: {},
  http: {},
  // A Redis list used as a queue.
  publishes: { vote: ["votes"] },
  consumes: { worker: ["votes"] },
  // Without a name in its connection, the worker gets the default database: postgres.
  databases: { result: ["postgres"], vote: ["redis"], worker: ["postgres", "redis"] },
  externals: {},
  owners: { votes: "worker" },
  experts: {},
};

const configured = ["config-server"];
const petClinic = {
  name: "Spring PetClinic Microservices",
  org: "petclinic",
  upstream: {
    url: "https://github.com/spring-petclinic/spring-petclinic-microservices.git",
    commit: "13ada3ceb08d51569ce8a0fbb20f34ca64a6ef8c",
    folder: (repo) => `spring-petclinic-${repo}`,
  },
  repos: [
    "admin-server", "api-gateway", "config-server", "customers-service", "discovery-server", "genai-service",
    "vets-service", "visits-service",
  ],
  reads: {
    "customers-service": ["owners", "pets", "types"],
    "vets-service": ["specialties", "vet_specialties", "vets"],
    "visits-service": ["visits"],
  },
  writes: { "customers-service": ["owners", "pets"], "visits-service": ["visits"] },
  grpc: {},
  http: {
    "admin-server": configured,
    "api-gateway": [...configured, "customers-service", "genai-service", "vets-service", "visits-service"],
    "customers-service": configured,
    "discovery-server": configured,
    "genai-service": [...configured, "customers-service", "vets-service"],
    "vets-service": configured,
    "visits-service": configured,
  },
  publishes: {},
  consumes: {},
  databases: { "customers-service": ["petclinic"], "vets-service": ["petclinic"], "visits-service": ["petclinic"] },
  externals: { "config-server": ["github.com"], "genai-service": ["openai"] },
  owners: {
    owners: "customers-service", pets: "customers-service", types: "customers-service", specialties: "vets-service",
    vet_specialties: "vets-service", vets: "vets-service", visits: "visits-service",
  },
  experts: {},
};

const systems = [votingApp, petClinic];

export default systems;
