export async function parseApiResponse<T>(response: Response, fallbackError: string): Promise<T> {
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    if (response.status === 504 || text.trim().startsWith('<')) {
      throw new Error('The request timed out while waiting for AI generation. Please try again.');
    }
    throw new Error(fallbackError);
  }

  if (!response.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : fallbackError;
    throw new Error(errMsg);
  }

  return data as T;
}
