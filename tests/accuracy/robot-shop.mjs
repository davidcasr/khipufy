// A third system, with Node, Java, Python, Go, PHP and an nginx proxy. Labeled by hand before its first
// run, where the rules got 75% of precision and 50% of coverage. They were improved after that.
// Not labeled, on purpose: the load generator, telemetry, and MongoDB collections, which the rules don't cover.
const robotShop = {
  name: "Robot Shop",
  org: "robot-shop",
  // One repository, where each folder stands for one.
  upstream: { url: "https://github.com/instana/robot-shop.git", commit: "55292e2199f2fb00a165b1f7d3045fe7f8922038" },
  repos: ["cart", "catalogue", "dispatch", "mongo", "mysql", "payment", "ratings", "shipping", "user", "web"],
  reads: { ratings: ["ratings"], shipping: ["cities", "codes"] },
  writes: { ratings: ["ratings"] },
  grpc: {},
  http: {
    cart: ["catalogue"],
    payment: ["cart", "user"],
    ratings: ["catalogue"],
    shipping: ["cart"],
    // An nginx proxy.
    web: ["cart", "catalogue", "payment", "ratings", "shipping", "user"],
  },
  publishes: { payment: ["orders"] },
  consumes: { dispatch: ["orders"] },
  databases: { cart: ["redis"], catalogue: ["catalogue"], ratings: ["ratings"], shipping: ["cities"], user: ["redis", "users"] },
  externals: { payment: ["paypal.com"] },
  owners: { ratings: "ratings" },
  experts: {},
};

export default robotShop;
