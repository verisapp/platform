// End-to-end encryption for OffRouter's private models (dstack private-ai-gateway, E2EE v2).
// A WebCrypto port of spikes/offrouter/e2ee.ts (sealRequestV2 / openResponseV2), so it runs the
// same on Cloudflare Workers and in Node. Spec: spec/e2ee-v2.md of
// github.com/Dstack-TEE/private-ai-gateway (commit be2eb416).
//
// Why v2 and not v2.1: the enclave offers v2.1, but OffRouter's gateway only accepts v2 (tested
// 2026-12-08). Under v2 a relay could swap our reply key; that is why the report says the reply
// "passes OffRouter's gateway" instead of claiming it is private (docs/offrouter-test.md).
//
// Wire format per field (§4): ephemeral_pub (32) || iv (12) || ciphertext || tag (16), hex.

import { jcsBytes } from '@phala/aci-verifier';

export const ALGO_V2 = 'x25519-aes-256-gcm-hkdf-sha256';
const INFO_V2 = 'aci.e2ee.v2.x25519';

const subtle = globalThis.crypto.subtle;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
export function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.replace(/^0x/, '');
  if (clean.length % 2 || /[^0-9a-f]/i.test(clean)) throw new Error('not a hex string');
  const bytes = new Uint8Array(clean.length / 2);
  for (let index = 0; index < bytes.length; index++) bytes[index] = parseInt(clean.slice(index * 2, index * 2 + 2), 16);
  return bytes;
}
export const randomHex = (length: number) => toHex(globalThis.crypto.getRandomValues(new Uint8Array(length)));
const jcs = (value: unknown) => new Uint8Array(jcsBytes(value));

const importPublic = (raw: Uint8Array<ArrayBuffer>) => subtle.importKey('raw', raw, { name: 'X25519' }, true, []) as Promise<CryptoKey>;

/** The AES key for one field: HKDF-SHA256 over the X25519 shared secret, empty salt. */
async function fieldKey(privateKey: CryptoKey, publicKey: CryptoKey, usage: KeyUsage): Promise<CryptoKey> {
  const shared = await subtle.deriveBits({ name: 'X25519', public: publicKey }, privateKey, 256);
  const material = await subtle.importKey('raw', shared, 'HKDF', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: encoder.encode(INFO_V2) }, material, 256);
  return subtle.importKey('raw', bits, { name: 'AES-GCM' }, false, [usage]);
}

async function seal(recipient: CryptoKey, plaintext: Uint8Array<ArrayBuffer>, aad: Uint8Array<ArrayBuffer>): Promise<string> {
  const ephemeral = await subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']) as CryptoKeyPair;
  const key = await fieldKey(ephemeral.privateKey, recipient, 'encrypt');
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 }, key, plaintext));
  const ephemeralRaw = new Uint8Array(await subtle.exportKey('raw', ephemeral.publicKey));
  const out = new Uint8Array(32 + 12 + body.length);
  out.set(ephemeralRaw, 0); out.set(iv, 32); out.set(body, 44);
  return toHex(out);
}

async function open(privateKey: CryptoKey, sealedHex: string, aad: Uint8Array<ArrayBuffer>): Promise<string> {
  const data = fromHex(sealedHex);
  if (data.length < 32 + 12 + 16) throw new Error('ciphertext too short');
  const key = await fieldKey(privateKey, await importPublic(data.slice(0, 32)), 'decrypt');
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv: data.slice(32, 44), additionalData: aad, tagLength: 128 }, key, data.slice(44));
  return decoder.decode(plain);
}

export interface SealedRequest {
  headers: Record<string, string>;
  body: { model: string; messages: { role: string; content: string }[]; [key: string]: unknown };
  context: { clientPrivate: CryptoKey; aadModel: string; nonce: string; ts: number };
}

/** Encrypts every message's content to the enclave's verified key (§5: string content as raw text). */
export async function sealRequest(
  body: SealedRequest['body'], servicePublicKeyHex: string, aadModel: string,
): Promise<SealedRequest> {
  const service = await importPublic(fromHex(servicePublicKeyHex));
  const client = await subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']) as CryptoKeyPair;
  const nonce = randomHex(32);
  const ts = Math.floor(Date.now() / 1000);
  const messages = await Promise.all(body.messages.map(async (message, index) => {
    const aad = jcs({ purpose: 'aci.e2ee.request.v2', algo: ALGO_V2, model: aadModel, field: `messages.${index}.content`, nonce, ts });
    return { ...message, content: await seal(service, encoder.encode(String(message.content)), aad) };
  }));
  return {
    headers: {
      'X-E2EE-Version': '2',
      'X-Client-Pub-Key': toHex(new Uint8Array(await subtle.exportKey('raw', client.publicKey))),
      'X-Model-Pub-Key': servicePublicKeyHex,
      'X-E2EE-Nonce': nonce,
      'X-E2EE-Timestamp': String(ts),
    },
    body: { ...body, messages },
    context: { clientPrivate: client.privateKey, aadModel, nonce, ts },
  };
}

type Choice = { index?: number; message?: Record<string, unknown> };

/** Decrypts the reply's content fields. Any wrong tag, key or AAD throws. */
export async function openResponse(response: { id?: string; choices?: Choice[] }, context: SealedRequest['context']) {
  if (!Array.isArray(response.choices)) throw new Error('response has no choices array');
  const opened = structuredClone(response) as { id?: string; choices: Choice[]; [key: string]: unknown };
  for (const [position, choice] of opened.choices.entries()) {
    const index = Number.isInteger(choice.index) && (choice.index ?? -1) >= 0 ? choice.index! : position;
    for (const name of ['content', 'reasoning', 'reasoning_content']) {
      const value = choice.message?.[name];
      if (typeof value !== 'string' || value === '') continue;
      const aad = jcs({ purpose: 'aci.e2ee.response.v2', algo: ALGO_V2, model: context.aadModel, id: response.id ?? '', field: `choices.${index}.message.${name}`, nonce: context.nonce, ts: context.ts });
      choice.message![name] = await open(context.clientPrivate, value, aad);
    }
  }
  return opened;
}

/** Test helper: the enclave's side of v2, so the round trip can be checked without a paid call. */
export async function enclaveSide() {
  const pair = await subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']) as CryptoKeyPair;
  return {
    publicKeyHex: toHex(new Uint8Array(await subtle.exportKey('raw', pair.publicKey))),
    open: (sealedHex: string, aad: Uint8Array<ArrayBuffer>) => open(pair.privateKey, sealedHex, aad),
    sealReply: async (clientPubHex: string, plaintext: string, aad: Uint8Array<ArrayBuffer>) => seal(await importPublic(fromHex(clientPubHex)), encoder.encode(plaintext), aad),
    aad: (value: unknown) => jcs(value),
  };
}
