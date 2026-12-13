/** Set by CloudFront in front of Amplify, which replaces whatever the browser sent. `x-forwarded-for` can be forged. */
export const VIEWER_HEADER = "cloudfront-viewer-address";

/**
 * Who is asking, from "address:port". The port changes with each connection, and one IPv6 connection owns
 * a whole /64, so only the address or that prefix counts. Without the header (local) everyone is one visitor.
 */
export function visitorOf(viewer: string | null) {
  const address = viewer?.trim().replace(/:\d+$/, "").replace(/^\[|\]$/g, "").toLowerCase();
  if (!address) return "unknown";
  if (!address.includes(":")) return address;
  const [head, tail] = address.split("::").map((part) => part.split(":").filter(Boolean));
  const groups = tail ? [...head, ...Array(Math.max(8 - head.length - tail.length, 0)).fill("0"), ...tail] : head;
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}
