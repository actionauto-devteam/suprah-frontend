/**
 * Notification fetches use plain fetch, so a 401 never enters the api-client
 * refresh interceptor. Retry once with the latest stored access token and
 * never treat that 401 as a sign-out.
 */
export async function fetchWithLatestStoredTokenRetry(options: {
  initialToken: string;
  readLatestToken: () => string | null;
  fetchOnce: (token: string) => Promise<Response>;
}): Promise<Response> {
  const first = await options.fetchOnce(options.initialToken);
  if (first.status !== 401) return first;

  const latest = options.readLatestToken();
  if (!latest) return first;
  return options.fetchOnce(latest);
}
