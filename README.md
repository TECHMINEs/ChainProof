<div align="center">

<a href="https://techmines.github.io/"><img src="apps/web/public/logo-lockup.svg" alt="ChainProof by TECHMINES" height="84" /></a>

# ChainProof

**Tamper-evident chain of custody for forensic evidence, anchored on Polygon.**

[![ChainProof CI](https://github.com/TECHMINEs/ChainProof/actions/workflows/ci.yml/badge.svg)](https://github.com/TECHMINEs/ChainProof/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma)
![Solidity](https://img.shields.io/badge/Solidity-0.8.24-363636?logo=solidity)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)

</div>

ChainProof records every hand-off of a forensic exhibit, from seizure through lab analysis to court, as a cryptographically linked event. Each exhibit is hashed, pinned to IPFS and anchored on Polygon. A tampered record shows up immediately in a three-layer integrity check (database ↔ IPFS ↔ blockchain), which anyone can verify on a public portal.

---

## Architecture

```mermaid
flowchart LR
    subgraph Web["Next.js 16 App Router"]
        UI["Dashboard · Evidence · Cases · Transfers<br/>QR Scanner · Analytics · Admin"]
        MW["Request proxy<br/>JWT session (jose)"]
        API["Route handlers /api/*<br/>Zod validation · RBAC · serverError()"]
    end

    PG[("PostgreSQL 15<br/>Prisma ORM")]
    Redis[("Redis 7<br/>WebAuthn challenges<br/>BullMQ report queue")]
    Worker["Report worker<br/>PDF + QR → Cloudinary"]
    IPFS["Pinata IPFS"]
    Chain["Polygon<br/>ChainOfCustody.sol"]
    ZK["snarkjs Groth16<br/>transfer proof"]
    Public["Public /verify portal"]

    UI --> MW --> API
    API --> PG
    API --> Redis --> Worker --> PG
    API -->|"metadata JSON"| IPFS
    API -->|"registerEvidence · recordTransfer<br/>recordMerkleCheckpoint"| Chain
    API --> ZK
    Public --> API
```

**Repository layout (npm workspaces):** `apps/web` (Next.js app and API), `apps/contracts` (Hardhat and Solidity), `packages/db` (Prisma schema), `packages/crypto` (hashing, Merkle trees, ZK, PDF) and `packages/types` (shared domain types).

## Tech Stack

- **App:** Next.js 16 (App Router, route handlers, request proxy), React 19, TypeScript (strict), Tailwind CSS, Recharts, TanStack Query
- **Data:** PostgreSQL 15 via Prisma, and Redis 7 (ioredis) with a BullMQ job queue
- **Auth:** JWT sessions (jose, httpOnly cookie), bcrypt passwords, WebAuthn passkeys (`@simplewebauthn`) and Ethereum wallet linking
- **Blockchain:** Solidity 0.8.24, OpenZeppelin AccessControl, Hardhat, ethers v6 and Polygon
- **Cryptography:** SHA-256 evidence hashing, Merkle checkpoints, snarkjs Groth16 proofs
- **Integrations:** Pinata (IPFS), Cloudinary (evidence photos and report PDFs), SendGrid (e-mail), Twilio (SMS), html5-qrcode
- **Ops:** Docker Compose (Postgres, Redis and web)

## Local Setup

**Prerequisites:** Node.js 20+, npm 10+ and Docker Desktop.

```bash
git clone https://github.com/TECHMINEs/ChainProof.git && cd ChainProof
npm install
cp .env.example apps/web/.env.local   # set DATABASE_URL and JWT_SECRET (openssl rand -hex 64)
bash scripts/setup.sh                  # starts Postgres + Redis, pushes the Prisma schema, compiles contracts, seeds the admin
npm run dev                            # http://localhost:3000
```

Other keys are optional. Without Cloudinary, evidence photos and report PDFs are kept in `apps/web/.uploads/`. Without Pinata, each exhibit gets a simulated CID and the IPFS check is skipped. Without a contract address and key, transfers stay off chain until they are synced. Without SendGrid or Twilio, no e-mail or SMS is sent.

**Seeded admin:** Employee ID `ADMIN-001`, password `admin-password-2026`. Change it immediately outside local development.

**Signing transfers:** accepting a transfer needs a signature, so each user first opens **Signing Methods** in the sidebar and registers a passkey or links a browser wallet. Passkeys work only when `RP_ID` and `EXPECTED_ORIGIN` match the address in the browser (`localhost` and `http://localhost:3000` in local development).

**Background report worker** (generates certificate PDFs):

```bash
npm run worker
```

**Full stack in Docker:**

```bash
cp .env.example .env
docker compose up --build              # web :3000 · Postgres :5432 · Redis :6379 · report worker
```

**Builds:**

| Command | Output |
|---|---|
| `npm run dev` | Development server at `/`, with the real API and database |
| `npm run build -w @chainproof/web` | Full server app at `/`, run with `npm run start -w @chainproof/web` |
| `cd apps/web && node build-pages.js` | The GitHub Pages demo in `apps/web/out/`: a static export under `/ChainProof` that answers from sample data and is read-only |

The demo's data lives in `apps/web/src/lib/demo/` and uses the shared `@chainproof/types`, so a change to an API shape that the demo does not follow fails the type check. Outside the demo, sample data is never used.

**Smart contracts:**

```bash
cd apps/contracts
npx hardhat test                       # 3 passing
npx hardhat node                       # local chain, in one terminal
npm run deploy                         # deploy to it, in another terminal
```

Then set two values in `apps/web/.env.local`: the printed address as `CHAIN_OF_CUSTODY_CONTRACT_ADDRESS`, and the private key of the node's Account #0 as `ADMIN_PRIVATE_KEY`. The chain is lost when the node stops, so deploy again after a restart.

## Key Features

- **Evidence registration:** each exhibit gets a SHA-256 metadata hash, an IPFS CID, a photo with EXIF/GPS extraction and a QR label. Its hash is recorded on chain with its first accepted transfer, or earlier when an admin or registrar syncs it.
- **Signed custody transfers:** the receiving officer accepts by signing with a passkey or their linked Ethereum wallet. The server verifies the signature against that officer's registered key and stores it with the transfer, so it can be checked again later. Each hand-off also has a Groth16 proof binding both officers, a combined data hash and on-chain `recordTransfer`.
- **Admin acceptance on the record:** an admin can accept for another officer only with their own signature and a written reason, and never for a transfer they started. The stored signature, the sender's notification and a flagged audit entry all name the admin, the officer and the reason.
- **Three-layer integrity verification:** database, IPFS and blockchain are compared, discrepancies are scored, and admins are alerted automatically on tampering.
- **Merkle checkpoints:** batches of evidence hashes are rolled into a single on-chain root.
- **Public verification portal:** anyone can confirm an exhibit's status and blockchain sync via `/verify/:id`, without logging in.
- **Role-based access:** Admin, Officer, Registrar and Auditor roles are enforced in both list and detail endpoints, through one shared access filter.
- **Analytics:** transfers by day, evidence by type, officer activity and anomaly detection.
- **Report PDFs:** certificates of authenticity, with real QR codes that link back to the verification portal.
- **Field use:** an in-browser QR scanner, an installable PWA, and offline scan sync that is validated with Zod.

## Engineering Highlights

- **End-to-end type safety.** TypeScript runs in strict mode. Pages consume the shared `@chainproof/types` domain models, and Prisma `where`/JSON inputs are fully typed, with no `any` in the codebase.
- **WebAuthn byte handling done right.** Credential IDs are persisted as base64url and converted to bytes in a single helper. Passkey options and assertions round-trip correctly with SimpleWebAuthn 13.
- **Least-privilege responses.** User relations are embedded through a shared `publicUserSelect`, so password hashes can never leak into API payloads.
- **Composable access control.** RBAC is expressed as a Prisma filter and combined with search clauses via `AND`, rather than overwriting them.
- **Uniform error contract.** `serverError()` logs the real failure on the server and returns a generic message, so stack traces never reach the client.
- **Contract design.** OpenZeppelin `AccessControl` roles (REGISTRAR, ADMIN), a pausable registry, and on-chain Merkle proof verification.

## Known Limitations

- **ZK proofs fall back to simulation:** the Circom circuit artefacts (`public/zk/transfer_js/transfer.wasm` and `public/zk/transfer_final.zkey`) are not committed. Until they are generated, transfers store a clearly marked simulated proof.
- **Adding a signing method needs only a signed-in session:** registering a passkey or linking a wallet does not ask for the password again. Each one is written to the audit log.
- **Signatures are stored off-chain:** the on-chain `recordTransfer` entry holds the receiving officer's address and the combined data hash, not the signature or the fact that an admin accepted.
- **Older transfers may be unsigned:** transfers accepted before signatures were enforced hold placeholder text, and the transfers page shows them as "No verified signature".

---

<div align="center">

Created by **Pranav Jangid** | [**TECHMINES**](https://github.com/TECHMINEs)

</div>
