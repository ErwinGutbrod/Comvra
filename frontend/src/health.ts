export type Health = 'Healthy' | 'Unhealthy' | 'Unavailable';

const timeoutMs = 5000;

export async function getHealth(): Promise<Health> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch('/api/health', { signal: controller.signal });
    // Read the body whatever the HTTP status is: 503 can carry a valid answer.
    const body: unknown = await response.json();
    if (!isHealthBody(body)) {
      return 'Unavailable';
    }
    return response.ok && body.status === 'Healthy' ? 'Healthy' : 'Unhealthy';
  } catch {
    return 'Unavailable';
  } finally {
    clearTimeout(timer);
  }
}

function isHealthBody(body: unknown): body is { status: string } {
  return (
    typeof body === 'object' && body !== null && 'status' in body && typeof body.status === 'string'
  );
}
