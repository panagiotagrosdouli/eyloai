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
    if (response.status === 429 && response.receipt?.error === 'Contact request limit reached. Please try again later.') throw new Error('You have reached the contact request limit. Your message has not been sent. Please try again later.');
    if (response.status === 503 && response.receipt?.error === 'The contact form is currently unavailable. Please try again later.') throw new Error('Message delivery is currently unavailable. Your message has not been sent.');
    if (response.status === 400 && response.receipt?.error === 'Please complete all fields with valid information.') throw new Error('Please check your information and complete all required fields.');
    if ((response.status === 403 && response.receipt?.error === 'Invalid request origin.') ||
        (response.status === 413 && response.receipt?.error === 'Request too large.')) throw new Error('The request was rejected. Your message has not been sent.');
    if (response.status !== 200 || response.receipt?.ok !== true ||
        response.receipt?.delivery_status !== 'accepted_by_provider') throw new Error(unknown);
    return { delivery_status: 'accepted_by_provider' };
  } catch (error) {
    // Network errors, malformed replies and provider errors cannot prove non-delivery.
    if (error instanceof Error && [
      unknown,
      'You have reached the contact request limit. Your message has not been sent. Please try again later.',
      'Message delivery is currently unavailable. Your message has not been sent.',
      'Please check your information and complete all required fields.',
      'The request was rejected. Your message has not been sent.',
    ].includes(error.message)) throw error;
    throw new Error(unknown);
  } finally {
    clearTimeout(timer);
  }
}
