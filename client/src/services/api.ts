export async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message || `Request failed (${response.status}). Check that the API is running.`);
  if (body === null) throw new Error('The API returned an unreadable response.');
  return body as T;
}
