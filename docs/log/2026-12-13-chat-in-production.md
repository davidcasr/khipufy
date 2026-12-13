# 2026-12-13 · Chat and new summaries in production

- **Done:** the chat, the change plan and the product view are in production (PRs #20 and #21), with the demo seeded again using Claude Haiku 4.5.
- **Scanner:** deployed to preview and production with the new summaries and Claude Haiku 4.5 instead of Amazon Nova Lite, because Nova made up business rules.
- **Skill (`aws-amplify`):** an integration is connected to each environment separately, and the app only gets its variables in the next deploy. That is why the chat was connected first.
- **Checked:** on `www.khipufy.com` at 1440 and 375px, the demo pages load without errors and the chat answers in both languages. Forging the address headers does not make a new visitor. `db lint` only gives the intentional warning about `chat_questions`.
- **Checked in both scanners:** the function starts and reaches its database, its role may call Claude Haiku 4.5 (IAM simulation), and the API rejects a request without a session.
- **Not checked:** a real scan with the new model from Lambda, the chat with a real account in production, Safari and screen readers.

## Numbers

Costs use the prices in the code, not the bill.

| Run | Result |
| --- | --- |
| Deploy to production | 56 s (migrations 21 s, build 24 s, deploy 8.4 s) |
| Summaries of the 16 demo repositories | 111 s, 0.13 USD. 29 of 34 features have the plain text |

## Next

- Scan a real repository from the interface. Repositories scanned before today need a new scan to get the plain text.
- Clean the technical features that Nova left in the demo.
