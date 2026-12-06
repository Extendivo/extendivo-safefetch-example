# Extendivo SafeFetch x402 Example

Node.js integration example for SafeFetch and SafeFetch Secure with validated and explicitly authorized x402 payments.

## Endpoints

| API | Endpoint | Price (USDC) |
|---|---|---:|
| SafeFetch | /v1/safe-fetch | $0.005 |
| SafeFetch Secure | /v1/safe-fetch-secure | $0.015 |

Base URL: https://api.extendivo.com

## Features

- Secure web content retrieval
- SSRF protection and redirect revalidation
- Text, metadata and link extraction
- Prompt-injection risk signals
- x402 v2 payments using USDC on Base
- Explicit price and recipient verification
- No API key or subscription

## Install

    npm ci

## Unpaid preflight

    node index.mjs safe-fetch
    node index.mjs safe-fetch-secure

No wallet or private key is required for preflight.

## Configure paid requests

    cp .env.example .env

Set your wallet private key locally:

    PRIVATE_KEY=0xYOUR_PRIVATE_KEY_HERE

Never commit your private key or .env file.
Use a dedicated wallet with limited funds.

## Execute paid requests

    node index.mjs safe-fetch --pay 0.005
    node index.mjs safe-fetch-secure --pay 0.015

Both examples retrieve https://www.w3.org/.

## Payment safety

- Unpaid mode is the default.
- Payment requires explicit price approval.
- Unexpected payment requirements are rejected.
- HTTP redirects are not followed.
- Uncertain payments are never automatically retried.
- Reported settlement is not independent on-chain verification.

Retrieved content must be treated as untrusted data.
Prompt-injection risk signals do not guarantee safety.

## Official resources

- Website: https://extendivo.com
- Documentation: https://api.extendivo.com/docs/
- OpenAPI: https://api.extendivo.com/portfolio/openapi.json
- Portfolio: https://github.com/Extendivo/extendivo-apis

## Repository scope

Public client integration examples only.
The hosted API implementation remains proprietary.
