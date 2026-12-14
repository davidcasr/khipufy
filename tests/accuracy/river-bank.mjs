// What is really connected in the demo bank: Python and Java services over two shared databases. Read by
// hand from the code, as in astronomy-shop.mjs. First run: 11% of precision and 17% of coverage. Not labeled, on purpose: telemetry, the metadata server
// of the cloud and the OAuth address that each client registers.
const riverBank = {
  name: "River Bank",
  org: "khipufy-demo",
  repos: [
    "accounts-db", "balancereader", "bank-web", "contacts", "ledger-db", "ledgerwriter", "platform-config",
    "transactionhistory", "userservice",
  ],
  reads: {
    balancereader: ["transactions"],
    contacts: ["contacts"],
    transactionhistory: ["transactions"],
    userservice: ["users"],
  },
  writes: { contacts: ["contacts"], ledgerwriter: ["transactions"], userservice: ["users"] },
  grpc: {},
  http: {
    "bank-web": ["balancereader", "contacts", "ledgerwriter", "transactionhistory", "userservice"],
    ledgerwriter: ["balancereader"],
  },
  publishes: {},
  consumes: {},
  // The names come from platform-config, which sets ACCOUNTS_DB_URI and SPRING_DATASOURCE_URL.
  databases: {
    balancereader: ["postgresdb"],
    contacts: ["accounts-db"],
    ledgerwriter: ["postgresdb"],
    transactionhistory: ["postgresdb"],
    userservice: ["accounts-db"],
  },
  externals: {},
  // Only one service uses users and contacts. Three share transactions, so it stays with the repo that creates it.
  owners: { contacts: "contacts", transactions: "ledger-db", users: "userservice" },
  experts: {
    "accounts-db": ["Leo Fuentes"],
    balancereader: ["Leo Fuentes"],
    "bank-web": ["Leo Fuentes"],
    contacts: ["Leo Fuentes"],
    "ledger-db": ["Leo Fuentes"],
    ledgerwriter: ["Leo Fuentes"],
    "platform-config": ["Bruno Solano"],
    transactionhistory: ["Leo Fuentes"],
    userservice: ["Leo Fuentes"],
  },
};

export default riverBank;
