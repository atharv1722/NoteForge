import fs from 'node:fs/promises';
import path from 'node:path';

const writeQueues = new Map<string, Promise<unknown>>();
let tempNonce = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function enqueueFileOperation<T>(
  filePath: string,
  operation: () => Promise<T>
): Promise<T> {
  const key = path.resolve(filePath).toLowerCase();
  const prev = writeQueues.get(key) ?? Promise.resolve();

  const next = prev
    .catch(() => undefined)
    .then(() => operation());

  writeQueues.set(
    key,
    next.finally(() => {
      if (writeQueues.get(key) === next) {
        writeQueues.delete(key);
      }
    })
  );

  return next;
}

export async function atomicWriteFile(
  filePath: string,
  data: string | Buffer
): Promise<void> {
  const resolved = path.resolve(filePath);

  return enqueueFileOperation(resolved, async () => {
    const dir = path.dirname(resolved);
    await fs.mkdir(dir, { recursive: true });

    const nonce = ++tempNonce;
    const tmpPath = `${resolved}.${process.pid}.${Date.now()}.${nonce}.tmp`;
    const buffer = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;

    let handle: fs.FileHandle | null = null;
    try {
      handle = await fs.open(tmpPath, 'w');
      await handle.writeFile(buffer);
      await handle.sync();
      await handle.close();
      handle = null;

      let lastErr: unknown = null;
      const delays = [0, 25, 60, 140];
      for (let attempt = 0; attempt < delays.length; attempt++) {
        if (delays[attempt] > 0) {
          await sleep(delays[attempt]);
        }
        try {
          await fs.rename(tmpPath, resolved);
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (lastErr) {
        throw lastErr;
      }
    } catch (err) {
      if (handle) {
        await handle.close().catch(() => undefined);
      }
      await fs.unlink(tmpPath).catch(() => undefined);
      throw err;
    }
  });
}

export async function atomicWriteJson(
  filePath: string,
  payload: unknown
): Promise<void> {
  const serialized = `${JSON.stringify(payload, null, 2)}\n`;
  await atomicWriteFile(filePath, serialized);
}

export async function readJsonFile<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'ENOENT'
    ) {
      return null;
    }
    throw err;
  }
}
