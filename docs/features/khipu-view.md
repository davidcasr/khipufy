# Khipu view

A drawing of the whole company as a khipu, inside the map. It answers one question: where are the risks? To follow one connection, the connections view of the map works better.

## How it works

It is the first view of the map, in the demo and in each workspace, because it opens with a finding. The connections are at `?view=links`, and each layer at `?view=links&layer=product` or `people`.

| Part | Meaning |
| --- | --- |
| Headline | The system to look at first. The panel lists up to five, with the reasons, who to ask and a link to the impact |
| Above the main cord | Name, high risk, features and active people of each system |
| Main cord | The company |
| Each cord | A service, or a repository without one. It hangs down to the last thing it shares |
| Each named row | One table, queue or database. A knot means that the system of that cord uses it |
| Thick ring | Direct access: the system reaches a table without its owner |
| Square | The system only creates it, like an infrastructure repository. Nothing shows that it uses it |
| Broken outline | Not sure: the confidence of the link is under 0.80. The details have the number |

Picking a system or a row opens the same details as the map, with the files behind each link. Picking a row also keeps in view only the systems that share it.

## Rules and edge cases

- **Order of the cords:** high risk first, then the ones that reach more tables without their owner, then by name.
- **Which data gets a row:** what two or more systems use, without counting the ones that only create it, or what someone reaches without its owner. At most 8 rows, the ones with direct access first. A note under the drawing counts the rest.
- **A short cord without knots** is a system that shares no data. By default the drawing hides them behind a checkbox, "Only systems that share data", which counts how many are left.
- **One knot per thing.** A table that a service reads and writes is one knot. Direct access wins, and using it wins over creating it. The knot shows the confidence of that link.
- **What to look at first:** systems with direct access, that nobody active knows, or with high [knowledge risk](graph-queries.md). The ones with a problem of data and another of people come first.
- **Risk:** the drawing only shows the high one. The details of each system show any.
- **Active people** are everyone with activity in the last 180 days, not only the three that the details name. A zero has a ring. Without history there is no number.
- **Who to ask:** the active person who knows the system best. If there is none, the one who best knows a system that uses the same data, and the panel names that system.
- **What is not drawn:** calls between services, domains and external APIs. They appear in the details.
- **Keyboard:** systems and rows are in the tab order. Knots are not, because they repeat what their row and their cord offer.

## Key files

- [`khipu.ts`](../../src/lib/khipu.ts): how the graph becomes cords, rows and knots
- [`map.ts`](../../src/lib/map.ts): the data of the view
- [`khipu-view.tsx`](../../src/components/app/khipu-view.tsx): the drawing

## Test it

`npm run test:unit` covers the rules above.
