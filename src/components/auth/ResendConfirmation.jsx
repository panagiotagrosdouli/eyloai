import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';

const WAIT_SECONDS = 60;

/** Lets someone whose confirmation email was lost or expired ask for another one. */
export default function ResendConfirmation({ email, redirectTo }) {
  const { resendConfirmation } = useAuth();
  const [wait, setWait] = useState(0);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);
  const busy = useRef(false);

  useEffect(() => {
    if (!wait) return undefined;
    const timer = setTimeout(() => setWait(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const send = async () => {
    if (busy.current || wait) return;
    busy.current = true;
    setSending(true);
    setNotice(null);
    try {
      const result = await resendConfirmation(email, redirectTo);
      if (result.ok) {
        setNotice({ ok: true, text: 'A new link was requested. Check your inbox and spam folder.' });
        setWait(WAIT_SECONDS);
      } else setNotice({ ok: false, text: result.error?.message || 'The email could not be sent. Please retry.' });
    } catch {
      setNotice({ ok: false, text: 'The email could not be sent. Check your connection and retry.' });
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  return (
    <div className="mt-4">
      <Button type="button" variant="outline" className="h-12 w-full rounded-xl font-medium" disabled={sending || wait > 0} onClick={send}>
        {sending ? 'Sending…' : wait ? `Send again in ${wait} s` : 'Send the confirmation email again'}
      </Button>
      {notice && (
        <p role={notice.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${notice.ok ? 'text-[var(--company-success)]' : 'text-[var(--company-error)]'}`}>{notice.text}</p>
      )}
    </div>
  );
}
