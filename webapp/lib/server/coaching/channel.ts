// One private chat completion through OffRouter, checked end to end (spec "inference sequence").
// Ported from spikes/offrouter/private-call.ts (tested 2026-12-08), using WebCrypto (e2ee.ts):
//   1. attestation with a fresh nonce
//   2. quote, nonce, key set and pinned release verified (@phala/aci-verifier, id-1 to id-4)
//   3. content encrypted to the verified key (E2EE v2)   4. X-E2EE-Applied confirmed
//   5. reply decrypted   6. receipt signature and request hash verified
// Every failed step stops the call; the caller shows "results only" with the step as the reason.
// Steps 1-3 are free; the model call in step 4 is the only paid request.

import { checkRequestBodyHash, checkResponseBodyHash, reportTranscript, verifyReceipt } from '@phala/aci-verifier';
import { ALGO_V2, openResponse, randomHex, sealRequest } from './e2ee';

export const OFFROUTER_URL = 'https://offrouter.org';

/**
 * Enclave releases we accept (compose hash measured into RTMR3). Trust on first use: OffRouter
 * publishes no reviewed release list, so this is the release seen on 2026-12-08
 * (spikes/offrouter/pinned.json). A new release fails step 2 until it is reviewed and added here.
 */
export const PINNED_COMPOSE_HASHES = ['86024c7ab23ad594a0dd03dbb89868e028b048f6819f6863c03c7f15acefacc1'];

// The app runs this after responding (next/server after() = waitUntil), which Cloudflare keeps alive
// for about 30 s, so every step is short. A normal run takes about 13 s (gemma, 2026-12-09).
const STEP_TIMEOUT_MS = 6_000;
const MODEL_TIMEOUT_MS = 20_000;

const REQUIRED_CHECKS = ['id-1', 'id-2', 'id-3', 'id-4'];
const STEP_REASON: Record<string, string> = {
  'id-1': 'the enclave quote could not be verified',
  'id-2': 'the enclave did not bind our request to its keys',
  'id-3': "the enclave's keys have expired",
  'id-4': 'the enclave runs a release we have not reviewed',
};

export class ChannelError extends Error {
  /** The paid model request was sent before the failure. */
  readonly paid: boolean;
  constructor(message: string, paid: boolean) { super(message); this.name = 'ChannelError'; this.paid = paid; }
}

export interface PrivateReply {
  content: string;
  usage?: Record<string, number>;
  chargeUsd: number | null;
  /** Kept with the coaching attempt as evidence. */
  attestation: { nonce: string; composeHash: string | null; checks: string[]; keyId: string };
  receipt: Record<string, unknown>;
  /** The signed receipt covers the exact reply bytes. Through OffRouter this is false (known gap). */
  replyProven: boolean;
}

type Attestation = { attestation: { workload_keyset: unknown } } & Record<string, unknown>;
type Keyset = { e2ee_public_keys: { algo: string; key_id: string; public_key: string }[] };

async function json<T>(response: Response, what: string): Promise<T> {
  if (!response.ok) throw new ChannelError(`${what} answered HTTP ${response.status}`, false);
  return response.json() as Promise<T>;
}

export async function privateChat(
  apiKey: string, model: string, messages: { role: string; content: string }[], maxTokens: number,
  options: {
    acceptedComposeHashes?: string[];
    tamper?: (report: Attestation) => Attestation;
    /** Runs just before the paid request is sent (the caller records the spend). */
    beforePaidCall?: () => Promise<void>;
  } = {},
): Promise<PrivateReply> {
  // 1-2. Attestation with a fresh nonce, verified before any key from it is used.
  const nonce = randomHex(32);
  let report = await json<Attestation>(await fetch(`${OFFROUTER_URL}/v1/private/attestation?nonce=${nonce}`, { signal: AbortSignal.timeout(STEP_TIMEOUT_MS) }), 'The attestation service');
  if (options.tamper) report = options.tamper(report); // tests only
  const transcript = await reportTranscript(structuredClone(report) as never, nonce, { online: true, acceptedComposeHashes: options.acceptedComposeHashes ?? PINNED_COMPOSE_HASHES });
  const lines = transcript.lines as { id: string; status: string; detail?: string }[];
  const failed = REQUIRED_CHECKS.find((id) => lines.find((line) => line.id === id)?.status !== 'pass');
  if (failed) throw new ChannelError(`Private channel refused: ${STEP_REASON[failed]} (${failed}).`, false);
  const verification = (transcript as unknown as { verification: { keyset: Keyset; workloadKeysetDigest: string } }).verification;
  const serviceKey = verification.keyset.e2ee_public_keys.find((entry) => entry.algo === ALGO_V2);
  if (!serviceKey) throw new ChannelError('Private channel refused: the verified enclave offers no E2EE v2 key.', false);

  // The AAD model: OffRouter binds ciphertext to `e2ee.model` from its model list.
  const catalog = await json<{ data: { id: string; e2ee?: { model: string } }[] }>(await fetch(`${OFFROUTER_URL}/v1/models`, { signal: AbortSignal.timeout(STEP_TIMEOUT_MS) }), 'The model list');
  const aadModel = catalog.data.find((item) => item.id === model)?.e2ee?.model;
  if (!aadModel) throw new ChannelError(`Private channel refused: ${model} is not offered with end-to-end encryption.`, false);

  // 3. Encrypt. No message text may remain readable.
  const sealed = await sealRequest({ model, messages, max_tokens: maxTokens, stream: false }, serviceKey.public_key, aadModel);
  const wireText = JSON.stringify(sealed.body);
  if (messages.some((message) => message.content.length > 20 && wireText.includes(message.content.slice(0, 40)))) {
    throw new ChannelError('Private channel refused: message text was readable after encryption.', false);
  }

  // 4. Send (the only paid request).
  await options.beforePaidCall?.();
  const response = await fetch(`${OFFROUTER_URL}/v1/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', ...sealed.headers },
    body: wireText,
    signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
  });
  const raw = new Uint8Array(await response.arrayBuffer());
  const rawText = new TextDecoder().decode(raw);
  if (!response.ok) throw new ChannelError(`The model service answered HTTP ${response.status}.`, true);
  if (response.headers.get('x-e2ee-applied') !== 'true') throw new ChannelError('The model service did not confirm end-to-end encryption.', true);

  // 5. Decrypt (a wrong key, tag or AAD throws).
  let content: string;
  let usage: Record<string, number> | undefined;
  try {
    const opened = await openResponse(JSON.parse(rawText), sealed.context);
    content = String(opened.choices[0]?.message?.content ?? '');
    usage = opened.usage as Record<string, number> | undefined;
  } catch (error) {
    throw new ChannelError(`The reply could not be decrypted: ${(error as Error).message}.`, true);
  }

  // 6. Receipt: OffRouter may only rename the model; the signed receipt must cover our exact request.
  const forwarded = response.headers.get('x-offrouter-forwarded');
  const changes = response.headers.get('x-offrouter-forwarded-changes') ?? '';
  if (!(forwarded === 'exact' || (forwarded === 'rewritten' && changes === 'model'))) {
    throw new ChannelError(`OffRouter changed the request (${forwarded ?? 'unknown'}${changes ? `: ${changes}` : ''}).`, true);
  }
  const receiptUrl = response.headers.get('x-offrouter-receipt-url');
  if (!receiptUrl) throw new ChannelError('The model service sent no receipt.', true);
  const receipt = await json<Record<string, unknown>>(await fetch(new URL(receiptUrl, OFFROUTER_URL), { headers: { authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(STEP_TIMEOUT_MS) }), 'The receipt service')
    .catch((error: Error) => { throw new ChannelError(error.message, true); });
  const signature = await verifyReceipt(receipt as never, verification.keyset as never, verification.workloadKeysetDigest);
  if (!signature.ok) throw new ChannelError('The receipt signature did not verify.', true);
  const payload = (receipt.payload ?? receipt) as never;
  // The request hash is over the decrypted body in compact JSON, with the enclave's model name.
  if (!await checkRequestBodyHash(payload, JSON.stringify({ ...sealed.body, model: aadModel, messages }))) {
    throw new ChannelError('The receipt does not cover our exact request.', true);
  }
  // Known gap (2026-12-08): OffRouter rewrites reply bytes, so this is false through OffRouter.
  const replyProven = await checkResponseBodyHash(payload, raw);

  const charge = Number(response.headers.get('x-offrouter-charge-usd'));
  return {
    content, usage, replyProven,
    chargeUsd: Number.isFinite(charge) ? charge : null,
    attestation: { nonce, composeHash: (transcript.composeHash as string | undefined) ?? null, checks: lines.map((line) => `${line.id} ${line.status}`), keyId: serviceKey.key_id },
    receipt,
  };
}
