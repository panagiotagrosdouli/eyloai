// SSE framing shared by the authenticated server relay and browser reader.
// Limits apply to bytes received, including incomplete or malicious frames.
export async function* readEyraEvents(body, maxBytes = 4 * 1024 * 1024, signal) {
  if (!body?.getReader) throw new Error('EYRA did not provide a response stream.');
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let previousCR = false;
  function decodeChunk(value, done) {
    let chunk;
    try { chunk = decoder.decode(value, { stream: !done }); }
    catch { throw new Error('EYRA returned an invalid response event.'); }
    // SSE permits CR, LF and CRLF, including a CRLF split across reads.
    if (!chunk) return '';
    const skipLF = previousCR && chunk.startsWith('\n');
    previousCR = chunk.endsWith('\r');
    return (skipLF ? chunk.slice(1) : chunk).replace(/\r\n?/g, '\n');
  }
  let buffer = ''; let bytes = 0; let ended = false;
  const abortRead = () => { void reader.cancel(signal.reason).catch(() => {}); };
  signal?.addEventListener('abort', abortRead, { once: true });
  try {
    signal?.throwIfAborted();
    while (true) {
      const { value, done } = await reader.read();
      signal?.throwIfAborted();
      let scanFrom = Math.max(0, buffer.length - 1);
      if (done) { ended = true; buffer += decodeChunk(undefined, true); }
      else { bytes += value.byteLength; if (bytes > maxBytes) throw new Error('EYRA stream exceeded its response budget.'); buffer += decodeChunk(value, false); }
      let separator;
      while ((separator = buffer.indexOf('\n\n', scanFrom)) >= 0) {
        signal?.throwIfAborted();
        const frame = buffer.slice(0, separator);
        buffer = buffer.slice(separator + 2);
        scanFrom = 0;
        const data = frame.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
        if (!data || data === '[DONE]') continue;
        let event;
        try { event = JSON.parse(data); } catch { throw new Error('EYRA returned an invalid response event.'); }
        if (!event || typeof event !== 'object' || Array.isArray(event)
          || typeof event.type !== 'string' || !event.type.trim()) {
          throw new Error('EYRA returned an invalid response event.');
        }
        yield event;
      }
      if (done) {
        if (buffer.trim()) throw new Error('EYRA stream ended in an incomplete event.');
        break;
      }
    }
  } finally {
    signal?.removeEventListener('abort', abortRead);
    if (!ended) {
      // Cancellation closes the reader synchronously, but the underlying
      // source may never acknowledge it. Completion, protocol errors and
      // early consumer exit must not wait for that acknowledgement.
      void reader.cancel().catch(() => {});
    }
    reader.releaseLock();
  }
}

export async function relayEyraResponse(body, onDelta) {
  let text = ''; let completed = null;
  for await (const event of readEyraEvents(body)) {
    if (event.type === 'response.output_text.delta') {
      if (typeof event.delta !== 'string') throw new Error('Invalid EYRA text event.');
      text += event.delta;
      if (text.length > 40_000) throw new Error('EYRA response exceeded its text budget.');
      await onDelta(event.delta);
    } else if (event.type === 'response.completed') {
      if (event.response?.status !== 'completed') throw new Error('EYRA generation did not complete.');
      completed = event.response;
      // The provider terminal event confirms completion. Waiting for transport
      // EOF can turn a finished answer into a later timeout or disconnect.
      break;
    } else if (event.type === 'response.incomplete') {
      // Use only provider-defined enum values; never log upstream error text.
      // OpenAI may exhaust the token budget before producing any visible text.
      const reason = event.response?.incomplete_details?.reason;
      if (reason === 'max_output_tokens') {
        throw new Error('EYRA provider exhausted output tokens.');
      }
      if (reason === 'content_filter') {
        throw new Error('EYRA provider stopped due to content filtering.');
      }
      throw new Error('EYRA generation did not complete.');
    } else if (['error', 'response.failed'].includes(event.type)) {
      throw new Error('EYRA generation did not complete.');
    }
  }
  if (!completed || !text.trim() || !Array.isArray(completed.output)
    || completed.output.some(item => !item || typeof item !== 'object' || Array.isArray(item)
      || item.type === 'function_call'
      || (item.content !== undefined && !Array.isArray(item.content)))) {
    throw new Error('EYRA stream did not confirm a completed text response.');
  }
  const content = completed.output.flatMap(item => item.content || []);
  if (content.some(item => !item || typeof item !== 'object' || Array.isArray(item)
    || (item.type === 'output_text' && typeof item.text !== 'string'))) {
    throw new Error('EYRA completed without a valid final response.');
  }
  const finalText = content.filter(item => item.type === 'output_text').map(item => item.text).join('\n').trim();
  if (!finalText || finalText.length > 40_000) throw new Error('EYRA completed without a valid final response.');
  return { text: finalText, response_id: completed.id, model: completed.model };
}


/**
 * Read EYLO's relay protocol through its terminal event, not transport EOF.
 * @param {ReadableStream<Uint8Array>} body
 * @param {{signal?: AbortSignal, onDelta?: (delta: string) => void}} [options]
 */
export async function readEyraReply(body, { signal, onDelta } = {}) {
  let characters = 0;
  for await (const event of readEyraEvents(body, undefined, signal)) {
    signal?.throwIfAborted();
    if (event.type === 'delta') {
      if (typeof event.delta !== 'string') throw new Error('EYRA returned an invalid text event.');
      characters += event.delta.length;
      if (characters > 40_000) throw new Error('EYRA response exceeded its text budget.');
      onDelta?.(event.delta);
    } else if (event.type === 'done') {
      if (typeof event.text !== 'string' || !event.text.trim() || event.text.length > 40_000) {
        throw new Error('EYRA did not confirm the completed response.');
      }
      return event.text;
    } else if (event.type === 'error') {
      // Server codes are allowlisted; never repeat arbitrary error messages.
      const code = ['EYRA_INCOMPLETE', 'EYRA_STREAM_INCOMPLETE'].includes(event.code)
        ? event.code : 'EYRA_STREAM_INCOMPLETE';
      throw Object.assign(new Error('EYRA did not complete the response.'), { code });
    }
  }
  signal?.throwIfAborted();
  throw new Error('EYRA did not confirm the completed response.');
}
