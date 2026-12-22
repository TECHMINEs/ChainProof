import { ethers } from 'ethers';

const rpcUrl = process.env.POLYGON_RPC_URL || 'http://127.0.0.1:8545';
const contractAddress = process.env.CHAIN_OF_CUSTODY_CONTRACT_ADDRESS || '';
const privateKey = process.env.ADMIN_PRIVATE_KEY || '';

if (!privateKey) {
  if (process.env.NODE_ENV === 'production') {
    console.warn('⚠️  ADMIN_PRIVATE_KEY environment variable is not set. Blockchain transactions will not execute.');
  } else {
    console.warn('⚠️  WARNING: ADMIN_PRIVATE_KEY is not set. Blockchain write operations will fail. This is acceptable in development without a running chain.');
  }
}

let provider: ethers.JsonRpcProvider | ethers.AbstractProvider;
try {
  const connection = new ethers.FetchRequest(rpcUrl);
  connection.timeout = 15_000;
  // No response cache: a cached nonce makes a second transaction sent soon after the first one fail
  provider = new ethers.JsonRpcProvider(connection, undefined, { cacheTimeout: -1 });
} catch {
  provider = ethers.getDefaultProvider();
}

let wallet: ethers.Wallet | null = null;
if (privateKey) {
  try {
    wallet = new ethers.Wallet(privateKey, provider);
  } catch (e) {
    console.warn('⚠️  Failed to initialize ethers Wallet with ADMIN_PRIVATE_KEY:', e);
  }
}

export const abi = [
  "function registerEvidence(string calldata evidenceId, string calldata metadataHash) external",
  "function recordTransfer(string calldata transferId, string calldata evidenceId, string calldata combinedHash, string calldata location, address toOfficer, bool verifiedWithZK) external",
  "function recordMerkleCheckpoint(string calldata batchId, bytes32 merkleRoot) external",
  "function flagEvidence(string calldata evidenceId) external",
  "function evidenceRecords(string) view returns (string evidenceId, string metadataHash, address registrar, uint256 registeredAt, bool exists, bool isFlagged, uint256 transferCount)",
  "function transferRecords(string) view returns (string transferId, string evidenceId, string combinedHash, string location, address fromOfficer, address toOfficer, uint256 timestamp, bool isVerified)",
  "function verifyMerkleProof(bytes32 leaf, bytes32[] calldata proof, bytes32 root) pure returns (bool)"
];

const targetAddress = (contractAddress && ethers.isAddress(contractAddress))
  ? contractAddress
  : ethers.ZeroAddress;

export const contractClient = wallet
  ? new ethers.Contract(targetAddress, abi, wallet)
  : new ethers.Contract(targetAddress, abi, provider);

/** False when no key or contract address is set; transfers then stay off chain until they are synced. */
export const chainConfigured = !!wallet && targetAddress !== ethers.ZeroAddress;

// Shared by every route in this process, which may each hold their own copy of this module
const shared = globalThis as unknown as { chainQueue?: Promise<unknown> };

/** Sends one transaction at a time, so that two never take the same nonce, then waits for the receipt. */
export async function sendTransaction(method: string, ...args: unknown[]): Promise<ethers.TransactionReceipt> {
  const sent: Promise<ethers.ContractTransactionResponse> = (shared.chainQueue ?? Promise.resolve())
    .then(() => contractClient.getFunction(method).send(...args));
  shared.chainQueue = sent.catch(() => undefined);
  const receipt = await (await sent).wait();
  if (!receipt) throw new Error(`No receipt for ${method}`);
  return receipt;
}
