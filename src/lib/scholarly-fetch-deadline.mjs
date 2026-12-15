export const SCHOLARLY_REQUEST_TIMEOUT_MS = 18_000;

/**
 * Native fetch keeps its signal attached during response body consumption.
 * Do not clear the deadline or detach caller cancellation when headers arrive.
 * Each provider has its own deadline; the caller can cancel the whole fanout.
 */
export async function fetchScholarlyWithDeadline(url, options = {}, {
  fetchImpl = fetch, deadline = AbortSignal.timeout(SCHOLARLY_REQUEST_TIMEOUT_MS),
} = {}) {
  const { signal: callerSignal, ...fetchOptions } = options;
  callerSignal?.throwIfAborted();
  const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline;
  signal.throwIfAborted();
  const response = await fetchImpl(url, { ...fetchOptions, signal });
  signal.throwIfAborted();
  return response;
}
