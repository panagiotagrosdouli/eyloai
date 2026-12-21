import SkipToContent from '@/components/SkipToContent';
import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { Link } from "react-router-dom";
import { prepareOfflineShell } from "@/lib/offline-shell.mjs";
import { getUsableSession, requireSupabase } from "@/lib/supabaseClient";
import {
  decryptOfflineSnapshot,
  encryptOfflineSnapshot,
  OFFLINE_PREFIX,
} from "@/lib/offline-vault.mjs";
import {
  workspaceButton as button,
  workspaceInput as input,
} from "@/components/projects/ProjectDocumentWorkspace";
export default function OfflineWorkspace() {
  const auth = useAuth();
  return <OwnedOfflineWorkspace key={auth.user?.id || "offline-local"} auth={auth} />;
}

function OwnedOfflineWorkspace({ auth }) {
  const { user, status, initializeAuth } = auth;
  const operationRef = useRef(null);
  const [passphrase, setPassphrase] = useState(""),
    [vault, setVault] = useState(null),
    [snapshot, setSnapshot] = useState(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const restoringOnlineAuth = online && ["idle", "loading"].includes(status);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const keys = (() => {
    try {
      return Object.keys(localStorage).filter(
        (key) =>
          key.startsWith(OFFLINE_PREFIX) &&
          (!user || key === OFFLINE_PREFIX + user.id),
      );
    } catch {
      return [];
    }
  })();
  const [selected, setSelected] = useState(() => keys.length === 1 ? keys[0] : "");
  const cancelOperation = () => {
    operationRef.current = null;
    setBusy(false);
    setSnapshot(null);
    setPassphrase("");
  };
  useEffect(() => () => { operationRef.current = null; }, []);
  useEffect(() => {
    const restore = () => {
      if (navigator.onLine && ["idle", "error"].includes(status))
        void initializeAuth();
    };
    const lock = () => {
      if (document.visibilityState === "hidden") {
        cancelOperation();
      }
    };
    restore();
    window.addEventListener("online", restore);
    document.addEventListener("visibilitychange", lock);
    return () => {
      window.removeEventListener("online", restore);
      document.removeEventListener("visibilitychange", lock);
    };
  }, [status, initializeAuth]);
  const act = async (fn) => {
    if (operationRef.current) return;
    const operation = {};
    operationRef.current = operation;
    const isCurrent = () => operationRef.current === operation;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn(isCurrent);
    } catch (f) {
      if (isCurrent()) setError(f.message);
    } finally {
      if (isCurrent()) { operationRef.current = null; setBusy(false); }
    }
  };
  const prepare = () =>
    act(async (isCurrent) => {
      if (!online || status !== "authenticated" || !user?.id) throw new Error("Wait for the authenticated account before preparing a snapshot.");
      if (passphrase.length < 12 || passphrase.length > 200) throw new Error("Use an offline passphrase between 12 and 200 characters.");
      if (
        !window.confirm(
          "Store an encrypted read-only snapshot on this browser? It contains up to 500 recent Notes and 100 projects, not a complete backup. Signing out clears this cache.",
        )
      )
        return;
      const session = await getUsableSession({
        required: true,
        validate: true,
      });
      if (!isCurrent()) return;
      if (!user?.id || session.user.id !== user.id) throw new Error("Account changed; snapshot cancelled.");
      const [notes, projects] = await Promise.all(
        ["notes", "projects"].map((table, i) =>
          requireSupabase()
            .from(table)
            .select("*")
            .eq("user_id", session.user.id)
            .order("updated_date", { ascending: false })
            .limit(i ? 100 : 500),
        ),
      );
      if (notes.error || projects.error)
        throw new Error("Snapshot sources could not be read.");
      const current = await getUsableSession({
        required: true,
        validate: true,
      });
      if (current.user.id !== session.user.id)
        throw new Error("Account changed; snapshot cancelled.");
      const record = {
        owner_id: session.user.id,
        created_at: new Date().toISOString(),
        notes: notes.data,
        projects: projects.data,
        coverage:
          "Recent 500 Notes and 100 projects; readonly, no file bytes or provider data.",
      };
      const encrypted = await encryptOfflineSnapshot(record, passphrase);
      const verified = await getUsableSession({
        required: true,
        validate: true,
      });
      if (verified.user.id !== session.user.id)
        throw new Error("Account changed; snapshot cancelled.");
      if (!isCurrent()) return;
      localStorage.setItem(
        OFFLINE_PREFIX + session.user.id,
        JSON.stringify(encrypted),
      );
      setVault(encrypted);
      setSelected(OFFLINE_PREFIX + session.user.id);
      setPassphrase("");
      if ("serviceWorker" in navigator && import.meta.env.PROD) {
        setNotice("Encrypted snapshot saved locally. Preparing the static Offline shell…");
        try {
          await prepareOfflineShell({
            serviceWorker: navigator.serviceWorker,
            resourceUrls: performance.getEntriesByType("resource").map(item => item.name),
            isCurrent,
          });
        } catch (cause) {
          if (!isCurrent()) return;
          setNotice("Encrypted snapshot saved locally. Static Offline shell is not verified.");
          throw cause;
        }
        if (!isCurrent()) return;
        setNotice(
          "Encrypted snapshot and static Offline shell prepared. Test an offline reload before relying on it.",
        );
      } else
        setNotice(
          "Encrypted snapshot saved. Offline shell caching requires a production HTTPS build; dev-mode offline reload is not verified.",
        );
    });
  return (
    <main className="eylo-page mx-auto max-w-4xl space-y-5 p-5">
      <SkipToContent />
      <Link to="/tools">All tools</Link>
      <h1 id="main-content" tabIndex={-1} className="text-2xl font-bold">Offline</h1>
      <p className="text-sm text-muted-foreground">
        Encrypted, opt-in, read-only snapshots. The separate passphrase is never
        stored. This cache is not a complete backup.
      </p>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {restoringOnlineAuth && <p role="status">Restoring the account. Offline controls will be ready when account checking finishes.</p>}
      <label className="block text-sm">
        Offline passphrase
        <input
          className={input}
          type="password"
          autoComplete="off"
          disabled={busy || restoringOnlineAuth}
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
        />
      </label>
      <button className={button} disabled={busy || status !== "authenticated" || !user?.id || !online} onClick={prepare}>
        Prepare encrypted snapshot while online
      </button>
      <label className="block text-sm">
        Stored account snapshot
        <select
          className={input}
          value={selected}
          disabled={busy || restoringOnlineAuth}
          onChange={(e) => {
            setSelected(e.target.value);
            setSnapshot(null);
          }}
        >
          <option value="">Choose snapshot</option>
          {[
            ...new Set([
              ...keys,
              ...(vault ? [OFFLINE_PREFIX + vault.owner_id] : []),
            ]),
          ].map((key) => (
            <option key={key}>{key}</option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          className={button}
          disabled={busy || restoringOnlineAuth || !selected}
          onClick={() =>
            act(async (isCurrent) => {
              const saved = JSON.parse(
                localStorage.getItem(selected) || "null",
              );
              if (!saved || selected !== OFFLINE_PREFIX + saved.owner_id || (user && saved.owner_id !== user.id))
                throw new Error("Choose a snapshot belonging to this account.");
              const decrypted = await decryptOfflineSnapshot(saved, passphrase);
              if (!isCurrent()) return;
              setSnapshot(decrypted);
              setPassphrase("");
              setNotice(
                "Read-only snapshot unlocked locally. Server authorization and current data are not verified offline.",
              );
            })
          }
        >
          Unlock locally
        </button>
        <button
          className={button}
          onClick={cancelOperation}
        >
          Lock snapshot
        </button>
        <button
          className={button}
          disabled={busy || restoringOnlineAuth || !selected}
          onClick={() => {
            if (window.confirm("Delete this browser’s encrypted snapshot?")) {
              localStorage.removeItem(selected);
              setSnapshot(null);
              setVault(null);
              setSelected("");
              setNotice("Local snapshot deleted.");
            }
          }}
        >
          Delete local snapshot
        </button>
      </div>
      {snapshot && (
        <section className="space-y-3">
          <h2 className="font-semibold">Snapshot from {snapshot.created_at}</h2>
          <p className="text-xs">{snapshot.coverage}</p>
          {snapshot.projects.map((row) => (
            <article
              key={row.id}
              className="rounded-lg border border-border p-3"
            >
              Project: {row.data?.title || "Untitled"}
            </article>
          ))}
          {snapshot.notes.map((row) => (
            <article
              key={row.id}
              className="rounded-lg border border-border p-3"
            >
              <h3 className="font-semibold">{row.data?.title}</h3>
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                {row.data?.content}
              </p>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
