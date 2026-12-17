// A system held out on purpose: labeled by hand on December 17, 2026, by reading its code and before any
// scan, and measured once. Its result is what to expect from code the rules have never seen. Do not improve
// the rules against it: if they change because of it, label another system and move this one with the rest.
// .NET 8: Marten on PostgreSQL, Redis, gRPC, EF Core on SQL Server and SQLite, RabbitMQ through MassTransit
// and a YARP gateway. One repository, where each folder stands for one.
// Not labeled, on purpose: Marten documents (catalog products, basket carts), like MongoDB collections in
// the other systems, and the RabbitMQ broker itself, like Kafka in the demo.
// Names follow the scanner's convention for case-insensitive databases (SQL Server, SQLite): lower case.
const FOLDERS = {
  catalog: "src/Services/Catalog",
  basket: "src/Services/Basket",
  discount: "src/Services/Discount",
  ordering: "src/Services/Ordering",
  gateway: "src/ApiGateways/YarpApiGateway",
  "shopping-web": "src/WebApps/Shopping.Web",
  "building-blocks": "src/BuildingBlocks",
};

const eshop = {
  name: "AspnetRun eShop Microservices",
  org: "eshop-microservices",
  upstream: {
    url: "https://github.com/aspnetrun/run-aspnetcore-microservices.git",
    commit: "e3549abf009c71e8c2550f292f3a8edf110550a1",
    folder: (repo) => FOLDERS[repo],
  },
  repos: Object.keys(FOLDERS),
  // Ordering reads customers and products when it seeds them, and the order items with every order.
  reads: { discount: ["coupons"], ordering: ["customers", "orderitems", "orders", "products"] },
  writes: { discount: ["coupons"], ordering: ["customers", "orderitems", "orders", "products"] },
  grpc: { basket: ["discount"] },
  // The gateway proxies three services; the web app reaches all of them through the gateway.
  http: { gateway: ["basket", "catalog", "ordering"], "shopping-web": ["gateway"] },
  // MassTransit names the exchange after the message type.
  publishes: { basket: ["BasketCheckoutEvent"], ordering: ["OrderCreatedIntegrationEvent"] },
  consumes: { ordering: ["BasketCheckoutEvent"] },
  databases: { basket: ["basketdb", "redis"], catalog: ["catalogdb"], discount: ["discountdb"], ordering: ["orderdb"] },
  externals: {},
  owners: { coupons: "discount", customers: "ordering", orderitems: "ordering", orders: "ordering", products: "ordering" },
  experts: {},
};

export default eshop;
