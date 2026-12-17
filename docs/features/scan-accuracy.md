# Scan accuracy

Measures how often the scanner is right, by comparing its graph with connections labeled by hand.

## How it works

1. [`tests/accuracy/`](../../tests/accuracy) holds the labels of six public systems: which service reads, writes, calls or publishes what, who owns each table and who knows each repository.
2. The script scans every repository with the real rules and saves the graph with the real migrations, in a throwaway database.
3. It compares the graph that people see with the labels, by type of connection.

**Precision** is how many of the connections shown are real. **Coverage** is how many of the real ones are shown.

## Results

December 14, 2026. "First run" is the result on code the rules had never seen. "Now" is after fixing what those runs showed, so it says that the fixes work, not what to expect from a new system.

| System | Stack | First run: precision / coverage | Now: precision / coverage |
| --- | --- | --- | --- |
| Astronomy Shop (demo) | Go, C#, Java, Python, Rust, PHP and others | 94% / 81% | 100% / 100% |
| River Bank (test demo, in preview) | Java, Python | 11% / 17% | 100% / 100% |
| Robot Shop | Node.js, Java, Python, Go, PHP | 75% / 50% | 100% / 100% |
| Voting App and Spring PetClinic | Python, Node.js, C#, Java | 81% / 58% | 97% / 86% |
| AspnetRun eShop (held out) | .NET 8 | 0% / 0% | not tuned to it |

Astronomy Shop was not new: the rules were first written with it. River Bank failed mainly because its services receive every address from deployment files, which the scanner did not read.

The owner is right in the 16 labeled tables. The expert is whoever made the most commits in the last 12 months: Khipufy puts that person first in 19 of 25 repositories, and among the first three in all.

### The held-out system

[`eshop-microservices.mjs`](../../tests/accuracy/eshop-microservices.mjs) was labeled on December 17, 2026, before any scan, and measured once: 24 real connections and 5 table owners, and the rules found one database, named after its engine (`sqlserver`) instead of `orderdb`, which counts as wrong. On .NET they miss:

- Connection strings under `ConnectionStrings` in `appsettings.json` (`Server=...;Database=OrderDb`) and `localhost:6379` for Redis.
- Entity Framework tables known only from a `DbSet<Order> Orders` and its migrations.
- gRPC clients registered with `AddGrpcClient<...>(o => o.Address = ...)`.
- MassTransit: `IPublishEndpoint.Publish(event)` and `IConsumer<Event>`.
- YARP clusters in `ReverseProxy` and Refit clients with a `BaseAddress`.

**Do not change the rules against it.** When the rules learn .NET, label another system first, measure it once and hold it out instead, and move this one with the others.

## What it still misses

- A Redis list used as a queue, such as the votes of Voting App.
- A database or an external system that a framework sets by default, without naming it in the repository.
- `customers-service > types` in PetClinic is shown as a write, and it only reads.
- MongoDB collections, and JPA entities without `@Table`.

## Rules and edge cases

- The script fails when a demo falls under 90% of precision. The held-out system never makes it fail.
- Labels come from reading the code, not from the scanner's answer. Telemetry is left out on purpose.
- When you change a rule, measure before and after. A new public system is worth more than a higher number on these.

## Key files

- [`measure.mjs`](../../tests/accuracy/measure.mjs): the script
- [`astronomy-shop.mjs`](../../tests/accuracy/astronomy-shop.mjs), [`river-bank.mjs`](../../tests/accuracy/river-bank.mjs): labels of the two demos

## Test it

`DATABASE_URL=… npm run measure -- --list` names every wrong and missed connection. It needs the same Postgres as [`test:graph`](graph-queries.md#test-it) and clones the repositories from GitHub, unless you pass folders with them.
