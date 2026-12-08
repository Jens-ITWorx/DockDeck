const DEFAULT_MAXIMUM_BYTES = 1024 * 1024;

export async function readBoundedJsonResponse<T>(
  response: Response,
  maximumBytes = DEFAULT_MAXIMUM_BYTES,
): Promise<T> {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maximumBytes)
    throw new Error("Integration response is too large");

  if (!response.body) throw new Error("Integration returned an empty response");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maximumBytes) {
        await reader.cancel();
        throw new Error("Integration response is too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = Buffer.concat(chunks, received).toString("utf8");
  return JSON.parse(body) as T;
}

export async function fetchBoundedJson<T>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 4_000,
  maximumBytes = DEFAULT_MAXIMUM_BYTES,
  fetcher: typeof fetch = fetch,
): Promise<T> {
  const response = await fetcher(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok)
    throw new Error(`Integration returned HTTP ${response.status}`);
  return readBoundedJsonResponse<T>(response, maximumBytes);
}

export async function fetchBoundedOk(
  url: string,
  init: RequestInit = {},
  timeoutMs = 4_000,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const response = await fetcher(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok)
    throw new Error(`Integration returned HTTP ${response.status}`);
}
