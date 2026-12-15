/**
 * Prepare only the static offline shell. Bound registration, activation and
 * acknowledgment together; a saved encrypted vault is a separate outcome.
 */
export async function prepareOfflineShell({
  serviceWorker, resourceUrls, isCurrent = () => true,
  createChannel = () => new MessageChannel(), timeoutMs = 15000,
}) {
  let timer;
  /** @type {{ channel: MessageChannel | null }} */
  const resources = { channel: null };
  let finished = false;
  const checkActive = () => {
    if (finished || !isCurrent()) throw new Error('Offline shell preparation cancelled.');
  };
  const operation = async () => {
    const registration = await serviceWorker.register('/sw-offline.js');
    checkActive();
    const ready = registration.active?.state === 'activated' ? registration : await serviceWorker.ready;
    checkActive();
    const worker = ready?.active;
    if (!worker || new URL(worker.scriptURL).pathname !== '/sw-offline.js') throw new Error('Offline shell worker is unavailable.');
    return new Promise((resolve, reject) => {
      const channel = createChannel();
      resources.channel = channel;
      channel.port1.onmessage = event => {
        if (event.data?.cached === true) resolve(true);
        else reject(new Error('Offline shell preparation was incomplete. Retry while online.'));
      };
      channel.port1.onmessageerror = () => reject(new Error('Offline shell receipt could not be read.'));
      worker.postMessage({ type: 'EYLO_CACHE_SHELL', urls: resourceUrls }, [channel.port2]);
    });
  };
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Static shell cache preparation timed out.')), timeoutMs);
  });
  try {
    await Promise.race([operation(), timeout]);
    checkActive();
  } finally {
    finished = true;
    clearTimeout(timer);
    const channel = resources.channel;
    if (channel) {
      channel.port1.onmessage = null;
      channel.port1.onmessageerror = null;
      channel.port1.close();
      channel.port2.close();
    }
  }
}
