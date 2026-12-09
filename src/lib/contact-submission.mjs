// Do not retry an uncertain POST: the email provider might already have accepted it.
export async function submitContactInquiry(url, form, fetcher = globalThis.fetch) {
  const unknown = 'Message delivery could not be confirmed. It may have been accepted. Please avoid immediately resending the same message.';
  const controller = new AbortController();
  let timer;
  try {
    const response = await Promise.race([
      (async () => {
        const response = await fetcher(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(form),
          signal: controller.signal,
        });
        if (response.status === 503) return { status: 503 };
        if (response.status === 400) return { status: 400 };
        if (response.status === 403 || response.status === 413) return { status: response.status };
        if (!response.ok) return { status: response.status };
        const receipt = await response.json();
        return { status: response.status, receipt };
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(unknown));
        }, 18_000);
      }),
    ]);
    if (response.status === 503) throw new Error('Message delivery is currently unavailable. Your message has not been sent.');
    if (response.status === 400) throw new Error('Please check your information and complete all required fields.');
    if (response.status === 403 || response.status === 413) throw new Error('The request was rejected. Your message has not been sent.');
    if (response.status !== 200 || response.receipt?.ok !== true ||
        response.receipt?.delivery_status !== 'accepted_by_provider') throw new Error(unknown);
    return { delivery_status: 'accepted_by_provider' };
  } catch (error) {
    // Network errors, malformed replies and provider errors cannot prove non-delivery.
    if (error instanceof Error && [
      unknown,
      'Message delivery is currently unavailable. Your message has not been sent.',
      'Please check your information and complete all required fields.',
      'The request was rejected. Your message has not been sent.',
    ].includes(error.message)) throw error;
    throw new Error(unknown);
  } finally {
    clearTimeout(timer);
  }
}
