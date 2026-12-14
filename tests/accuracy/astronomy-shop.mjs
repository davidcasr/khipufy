// What is really connected in the demo store, read by hand from the code of its 16 repositories and
// written down before comparing it with the scanner. Not labeled, on purpose: telemetry collectors,
// package registries and fonts.
const astronomyShop = {
  name: "Astronomy Shop",
  org: "khipufy-demo",
  repos: [
    "accounting", "ad", "cart", "checkout", "currency", "email", "fraud-detection", "legacy-backoffice", "payment",
    "platform-contracts", "platform-infra", "product-catalog", "quote", "recommendation", "shipping", "storefront-web",
  ],
  reads: {
    "product-catalog": ["catalog.products"],
    "legacy-backoffice": ["accounting.order", "accounting.orderitem", "accounting.shipping", "catalog.products"],
  },
  writes: {
    accounting: ["accounting.order", "accounting.orderitem", "accounting.shipping"],
    // The ALTER TABLE in sql/003 was run by hand on a table of another service: it counts as a write.
    "legacy-backoffice": ["accounting.order", "catalog.products"],
  },
  grpc: {
    checkout: ["cart", "currency", "email", "payment", "product-catalog", "shipping"],
    recommendation: ["product-catalog"],
    "storefront-web": ["ad", "cart", "checkout", "currency", "product-catalog", "recommendation"],
  },
  http: { shipping: ["quote"], "storefront-web": ["shipping"] },
  publishes: { checkout: ["orders"] },
  consumes: { accounting: ["orders"], "fraud-detection": ["orders"] },
  databases: {
    accounting: ["astronomy_db"],
    cart: ["valkey"],
    "legacy-backoffice": ["astronomy_db"],
    "product-catalog": ["astronomy_db"],
  },
  // flagd, the feature flag server. The storefront reaches it from the browser, through the proxy.
  externals: {
    ad: ["flagd"], cart: ["flagd"], checkout: ["flagd"], email: ["flagd"], "fraud-detection": ["flagd"],
    payment: ["flagd"], "product-catalog": ["flagd"], recommendation: ["flagd"], shipping: ["flagd"], "storefront-web": ["flagd"],
  },
  owners: {
    "accounting.order": "accounting",
    "accounting.orderitem": "accounting",
    "accounting.shipping": "accounting",
    "catalog.products": "product-catalog",
  },
  // Most commits in the 12 months before the last one, from `git log --no-merges`, without bots. Ties count.
  experts: {
    accounting: ["Ramiro Vega"],
    ad: ["Ramiro Vega"],
    cart: ["Ramiro Vega"],
    checkout: ["Ramiro Vega"],
    currency: ["Ximena Galvan", "Ramiro Mora", "Elena Solano"],
    email: ["Ramiro Vega"],
    "fraud-detection": ["Ramiro Vega", "Marina Encina"],
    "legacy-backoffice": ["Lucia Ferro"],
    payment: ["Ramiro Vega"],
    "platform-contracts": ["Greta Fuentes", "Elena Solano"],
    "platform-infra": ["Elena Solano"],
    "product-catalog": ["Ramiro Vega"],
    quote: ["Ramiro Vega"],
    recommendation: ["Ramiro Vega", "Ramiro Mora"],
    shipping: ["Ximena Galvan"],
    "storefront-web": ["Ramiro Vega"],
  },
};

export default astronomyShop;
