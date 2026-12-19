// FBB1 fixes the KDF parameters, salt and nonce sizes. Authenticate the header.
const encoder = new TextEncoder();
const magic = encoder.encode("FBB1");
export const maxBytes = 64 * 1024 * 1024;
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (password.length < 12 || password.length > 512) throw Error("password");
  const raw = encoder.encode(password);
  try {
    const base = await crypto.subtle.importKey("raw", raw, "PBKDF2", false, [
      "deriveKey",
    ]);
    return await crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  } finally {
    raw.fill(0);
  }
}
export async function pack(snapshot: unknown, password: string) {
  const header = crypto.getRandomValues(new Uint8Array(32));
  header.set(magic);
  const plain = encoder.encode(JSON.stringify(snapshot));
  if (plain.length + 48 > maxBytes) throw Error("size");
  try {
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: header.slice(20), additionalData: header },
      await key(password, header.slice(4, 20)),
      plain,
    );
    const bytes = new Uint8Array(32 + encrypted.byteLength);
    bytes.set(header);
    bytes.set(new Uint8Array(encrypted), 32);
    return bytes;
  } finally {
    plain.fill(0);
  }
}
export async function unpack(data: ArrayBuffer, password: string) {
  const bytes = new Uint8Array(data);
  if (
    bytes.length < 49 ||
    bytes.length > maxBytes ||
    !magic.every((b, i) => b === bytes[i])
  )
    throw Error("format");
  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: bytes.slice(20, 32),
      additionalData: bytes.slice(0, 32),
    },
    await key(password, bytes.slice(4, 20)),
    bytes.slice(32),
  );
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plain));
  } finally {
    new Uint8Array(plain).fill(0);
  }
}

export function portableRuntime(){
  return 'const encoder=new TextEncoder(),magic=encoder.encode("FBB1"),maxBytes='+maxBytes+';\n'+[key,pack,unpack].map(f=>f.toString()).join("\n");
}
