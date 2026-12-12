// Entry points of both Lambda functions (template.yaml).
import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import { createApi } from "./api.mjs";
import { adminClient } from "./backend.mjs";
import { createScanner } from "./scan-repo.mjs";
import { bedrockModel } from "./summaries/model.mjs";
import { tokens } from "./tokens.mjs";

const lambda = new LambdaClient({});

export const api = createApi({
  tokens,
  admin: () => adminClient(),
  startScan: (scan) =>
    lambda.send(
      new InvokeCommand({
        FunctionName: process.env.SCAN_FUNCTION,
        InvocationType: "Event",
        Payload: JSON.stringify(scan),
      }),
    ),
});

export const scanRepo = createScanner({ tokens, admin: () => adminClient(), ai: bedrockModel() });
