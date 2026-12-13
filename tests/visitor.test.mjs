// Who counts as one visitor of the demo: node --test tests/visitor.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { visitorOf } from "../src/lib/chat/visitor.ts";

test("the port does not make a new visitor", () => {
  assert.equal(visitorOf("198.51.100.10:46532"), "198.51.100.10");
  assert.equal(visitorOf("198.51.100.10:1"), visitorOf("198.51.100.10:65535"));
  assert.notEqual(visitorOf("198.51.100.10:1"), visitorOf("198.51.100.11:1"));
});

test("one IPv6 network is one visitor, however it is written", () => {
  const expected = "2001:db8:0:1::/64";
  assert.equal(visitorOf("2001:db8:0:1:aaaa:bbbb:cccc:dddd:443"), expected);
  assert.equal(visitorOf("2001:0DB8:0000:0001:0000:0000:0000:0009:51000"), expected);
  assert.equal(visitorOf("2001:db8:0:1::9:51000"), expected);
  assert.equal(visitorOf("[2001:db8:0:1::9]:51000"), expected);
  assert.notEqual(visitorOf("2001:db8:0:2::9:51000"), expected);
});

test("without the header everyone is the same visitor", () => {
  assert.equal(visitorOf(null), "unknown");
  assert.equal(visitorOf(" "), "unknown");
});
