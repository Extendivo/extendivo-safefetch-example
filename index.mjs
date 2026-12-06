import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";
import { ExactEvmScheme } from "@x402/evm";
import { x402Client, x402HTTPClient } from "@x402/fetch";

const NETWORK = "eip155:8453";
const ASSET = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";

const SERVICES = {
    "safe-fetch": {
        amount: "5000",
        price: "0.005",
        payTo: "0xa62a446c7bfc1d3dea1465e1a52282c11ade98da"
    },
    "safe-fetch-secure": {
        amount: "15000",
        price: "0.015",
        payTo: "0xc178bf873a3b484440c5cafc26fef1b6cd2a0edf"
    }
};

const args = process.argv.slice(2);
const [slug = "safe-fetch", mode, approvedPrice] = args;
const paid = mode === "--pay";

assert.ok(
    Object.hasOwn(SERVICES, slug),
    "Unsupported service"
);

assert.ok(
    args.length <= 1 ||
    (paid && args.length === 3),
    "Usage: node index.mjs [service] [--pay price]"
);

const expected = SERVICES[slug];
const endpoint = "https://api.extendivo.com/v1/" + slug;

if (paid) {
    assert.equal(
        approvedPrice,
        expected.price,
        "Approved price mismatch"
    );
}

const body = JSON.stringify({
    url: "https://www.w3.org/"
});

const headers = {
    "Content-Type": "application/json"
};

const preflight = await fetch(endpoint, {
    method: "POST",
    headers,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(20000)
});

const requiredHeader = preflight.headers.get("payment-required");

if (preflight.body) {
    await preflight.body.cancel();
}

assert.equal(preflight.status, 402);
assert.ok(requiredHeader, "Missing payment requirements");

const required = JSON.parse(
    Buffer.from(requiredHeader, "base64").toString("utf8")
);

assert.equal(required.x402Version, 2);
assert.equal(required.resource.url, endpoint);
assert.equal(required.accepts.length, 1);

const offer = required.accepts[0];

assert.equal(offer.scheme, "exact");
assert.equal(offer.network, NETWORK);
assert.equal(offer.asset.toLowerCase(), ASSET);
assert.equal(offer.amount, expected.amount);
assert.equal(offer.payTo.toLowerCase(), expected.payTo);

assert.ok(Number.isInteger(offer.maxTimeoutSeconds));
assert.ok(offer.maxTimeoutSeconds > 0);
assert.ok(offer.maxTimeoutSeconds <= 120);

assert.equal(offer.extra.name, "USD Coin");
assert.equal(offer.extra.version, "2");

assert.ok(
    offer.extra.assetTransferMethod === undefined ||
    offer.extra.assetTransferMethod === "eip3009"
);

assert.ok(Object.keys(offer.extra).every(
    key => ["name", "version", "assetTransferMethod"].includes(key)
));

console.log("Endpoint:", endpoint);
console.log("Payment requirements: VERIFIED");
console.log("Network:", NETWORK);
console.log("Price:", expected.price, "USDC");
console.log("Recipient: MATCHED");

if (!paid) {
    console.log("Mode: UNPAID");
    console.log("Payments initiated: 0");
    process.exit(0);
}

await import("dotenv/config");

const key = process.env.PRIVATE_KEY;

if (!/^0x[0-9a-fA-F]{64}$/.test(key || "")) {
    throw new Error("Missing or invalid PRIVATE_KEY");
}

const account = privateKeyToAccount(key);

const client = new x402Client();
client.register(NETWORK, new ExactEvmScheme(account));

const http = new x402HTTPClient(client);

const payload = await client.createPaymentPayload({
    x402Version: 2,
    resource: required.resource,
    accepts: [offer],
    ...(required.extensions?.bazaar
        ? { extensions: { bazaar: required.extensions.bazaar } }
        : {})
});

assert.equal(payload.x402Version, 2);

const authorization = payload.payload.authorization;

assert.equal(
    authorization.from.toLowerCase(),
    account.address.toLowerCase()
);

assert.equal(
    authorization.to.toLowerCase(),
    expected.payTo
);

assert.equal(
    BigInt(authorization.value),
    BigInt(expected.amount)
);

if (required.extensions?.bazaar) {
    payload.extensions = {
        ...payload.extensions,
        bazaar: required.extensions.bazaar
    };
}

const paymentHeaders = http.encodePaymentSignatureHeader(payload);

assert.ok(paymentHeaders["PAYMENT-SIGNATURE"]);

console.log("Mode: PAID");

try {
    const response = await fetch(endpoint, {
        method: "POST",
        headers: {
            ...headers,
            ...paymentHeaders
        },
        body,
        redirect: "error",
        signal: AbortSignal.timeout(120000)
    });

    console.log("HTTP:", response.status);

    const settlementHeader = response.headers.get("payment-response");

    if (settlementHeader) {
        const settlement = JSON.parse(
            Buffer.from(settlementHeader, "base64").toString("utf8")
        );

        console.log("Reported settlement:", settlement.success === true);
        console.log("Transaction:", settlement.transaction || "UNKNOWN");

        if (settlement.success !== true ||
            settlement.network !== NETWORK) {
            process.exitCode = 1;
        }
    } else {
        console.error("Settlement confirmation not provided");
        process.exitCode = 1;
    }

    const result = await response.text();

    try {
        console.log(JSON.stringify(JSON.parse(result), null, 2));
    } catch {
        console.log(JSON.stringify(result));
    }

    if (response.status !== 200) {
        process.exitCode = 1;
    }

    if (process.exitCode) {
        console.error("Review payment status before any retry.");
    }

} catch {
    console.error("Request or settlement status uncertain.");
    console.error("Do not automatically submit a new payment.");
    process.exitCode = 1;
}
