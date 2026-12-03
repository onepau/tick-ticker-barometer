/** A minimal in-memory R2Bucket for tests: put, get, head, delete, list (keys only). */
export class FakeR2 {
  readonly objects = new Map<string, { bytes: Uint8Array; contentType?: string }>();
  /** Set to make delete() throw, to test failure handling. */
  failDelete = false;

  async put(key: string, value: Uint8Array | ArrayBuffer | string | Blob, opts?: { httpMetadata?: { contentType?: string } }) {
    const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value instanceof Blob ? new Uint8Array(await value.arrayBuffer()) : new Uint8Array(value instanceof ArrayBuffer ? value : value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
    this.objects.set(key, { bytes, contentType: opts?.httpMetadata?.contentType });
    return { key, size: bytes.length };
  }

  async get(key: string) {
    const o = this.objects.get(key);
    if (!o) return null;
    const bytes = o.bytes;
    return {
      key,
      size: bytes.length,
      httpMetadata: { contentType: o.contentType },
      body: new Response(bytes as BodyInit).body!,
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    };
  }

  async head(key: string) {
    const o = this.objects.get(key);
    return o ? { key, size: o.bytes.length } : null;
  }

  async delete(keys: string | string[]) {
    if (this.failDelete) throw new Error("r2 delete failed");
    for (const k of Array.isArray(keys) ? keys : [keys]) this.objects.delete(k);
  }

  async list() {
    return { objects: [...this.objects.keys()].map((key) => ({ key })), truncated: false };
  }

  keys(): string[] {
    return [...this.objects.keys()];
  }

  /** For `env.UGC`. */
  get bucket(): R2Bucket {
    return this as unknown as R2Bucket;
  }
}
