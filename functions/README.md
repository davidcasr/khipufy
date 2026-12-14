# Khipufy functions

Two Lambda functions, deployed with SAM and separate from the Amplify app:

- **API** (`src/api.mjs`): connects GitHub, lists repos and starts scans. It verifies the user's JWT through the backend and keeps the GitHub token in SSM Parameter Store (SecureString).
- **scan-repo** (`src/scan-repo.mjs`): one execution per repo. It downloads the default branch, runs the rules in `src/scanner/` and saves the graph with `apply_scan`.

## Test

```bash
npm install
npm test        # needs the local stack: aws amplifygen3 local run
```

## Deploy

Deploy the app first: it applies the migrations the functions rely on. Take the three values from `aws amplifygen3 backend info --env preview --output json`.

```bash
sam build -t functions/template.yaml
sam deploy --stack-name khipufy-functions-preview --region us-east-2 --resolve-s3 --capabilities CAPABILITY_IAM \
  --parameter-overrides EnvironmentName=preview BackendUrl=<BackendUrl> PublishableKey=<PublishableKey> BranchArn=<BranchArn>
aws amplifygen3 var set SCAN_API_URL <ApiUrl> --env preview   # then deploy the app again
```

## Fill the demo workspaces

```bash
BACKEND_URL=<BackendUrl> AWS_REGION=us-east-2 node functions/dev/seed-demo.mjs <folder with the cloned repos> [org] [demo | demo-bank]
```

With `BEDROCK_MODEL_ID` it also writes the summaries, which spends money. `demo-bank` is created the first time and belongs in preview: production only has `demo`. Add `RESET_FEATURES=1` to remove the features of an older model first.
