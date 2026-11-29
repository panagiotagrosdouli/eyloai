import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { getUsableSession } from "@/lib/supabaseClient";
import { CV_TAG, EMPTY_CV, createCvDocx, createCvPdf, cvPlainText, parseCvNote, serializeCv, validateCvDraft } from "@/lib/cv-builder.mjs";

const fields = [
  ["name", "Full name", "text"], ["headline", "Professional headline", "text"],
  ["email", "Email", "email"], ["location", "Location", "text"],
  ["website", "Website (HTTPS)", "url"], ["summary", "Professional summary", "textarea"],
  ["skills", "Skills (one per line)", "textarea"], ["experience", "Experience (role, organization, dates, achievements)", "textarea"],
  ["education", "Education (degree, institution, dates)", "textarea"], ["publications", "Selected publications or work", "textarea"],
];
const control = "mt-1 w-full rounded-lg border border-border bg-background p-3 text-sm";
const button = "inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50";

export default function CvBuilder() {
  const { user } = useAuth();
  const owner = user?.id || null;
  const ownerRef = useRef(owner);
  const draftRef = useRef(/** @type {Record<string, string>} */ ({ ...EMPTY_CV }));
  const [draft, setDraft] = useState(/** @type {Record<string, string>} */ ({ ...EMPTY_CV }));
  const [saved, setSaved] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(selected ? parseCvNote(selected) : EMPTY_CV), [draft, selected]);

  const load = async (ownerId) => {
    if (!ownerId) { setSaved([]); setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const rows = await base44.entities.Note.list("-updated_date", 1000, ownerId);
      if (ownerRef.current !== ownerId) return;
      setSaved(rows.filter((note) => note.user_id === ownerId && note.tags?.includes(CV_TAG) && parseCvNote(note)));
    } catch (failure) {
      if (ownerRef.current === ownerId) setError(failure?.message || "Saved CVs could not be loaded.");
    } finally { if (ownerRef.current === ownerId) setLoading(false); }
  };

  useEffect(() => {
    ownerRef.current = owner;
    draftRef.current = { ...EMPTY_CV };
    setDraft(draftRef.current); setSaved([]); setSelected(null); setError(""); setNotice("");
    setBusy(false);
    void load(owner);
    return () => { if (ownerRef.current === owner) ownerRef.current = null; };
  }, [owner]);

  const open = (note) => {
    if (dirty && !window.confirm("Discard unsaved CV edits and open this saved version?")) return;
    const value = /** @type {Record<string, string> | null} */ (parseCvNote(note));
    if (!value) return;
    draftRef.current = value;
    setSelected(note); setDraft(value); setError(""); setNotice("");
  };
  const save = useCallback(async (event, automatic = false) => {
    event?.preventDefault();
    const ownerId = ownerRef.current;
    if (!ownerId || busy) return;
    const draftSnapshot = draft;
    setBusy(true); setError(""); setNotice("");
    try {
      const session = await getUsableSession({ required: true, validate: true });
      if (session.user.id !== ownerId || ownerRef.current !== ownerId) throw new Error("The signed-in account changed. Reload this CV.");
      const cv = /** @type {Record<string, string>} */ (validateCvDraft(draftSnapshot));
      const payload = { title: `CV · ${cv.name}`.slice(0, 200), content: serializeCv(cv), tags: [CV_TAG], project_id: null };
      const record = selected
        ? await base44.entities.Note.updateIfUnchanged(selected.id, payload, selected.updated_date, ownerId)
        : await base44.entities.Note.create(payload, ownerId);
      if (ownerRef.current !== ownerId || record.user_id !== ownerId) throw new Error("The CV save could not be confirmed for this account.");
      setSelected(record);
      setSaved((current) => [record, ...current.filter((item) => item.id !== record.id)]);
      if (JSON.stringify(draftRef.current) === JSON.stringify(draftSnapshot)) {
        draftRef.current = cv;
        setDraft(cv);
      }
      setNotice(automatic ? "CV autosaved privately with Notes version history." : "CV saved privately with Notes version history.");
    } catch (failure) { if (ownerRef.current === ownerId) setError(failure?.message || "CV could not be saved."); }
    finally { if (ownerRef.current === ownerId) setBusy(false); }
  }, [busy, draft, selected]);
  useEffect(() => {
    if (loading || busy || !owner || !dirty) return undefined;
    try { validateCvDraft(draft); } catch { return undefined; }
    const timer = window.setTimeout(() => { void save(undefined, true); }, 1200);
    return () => window.clearTimeout(timer);
  }, [draft, selected, dirty, busy, loading, owner, save]);

  const remove = async (note) => {
    const ownerId = ownerRef.current;
    if (!ownerId || !window.confirm(`Delete ${note.title}? This removes the saved CV note and its version history.`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await base44.entities.Note.delete(note.id, ownerId);
      if (ownerRef.current !== ownerId) return;
      setSaved((current) => current.filter((item) => item.id !== note.id));
      if (selected?.id === note.id) { draftRef.current = { ...EMPTY_CV }; setSelected(null); setDraft(draftRef.current); }
      setNotice("Saved CV deleted.");
    } catch (failure) { if (ownerRef.current === ownerId) setError(failure?.message || "CV could not be deleted."); }
    finally { if (ownerRef.current === ownerId) setBusy(false); }
  };
  const exportPdf = () => {
    try {
      createCvPdf(draft).save("eylo-cv.pdf"); setError(""); setNotice("PDF exported from the current CV draft.");
    } catch (failure) { setError(failure?.message || "PDF export failed."); }
  };
  const exportDocx = async () => {
    try {
      const blob = await createCvDocx(draft);
      const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "eylo-cv.docx"; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError(""); setNotice("DOCX exported from the current CV draft.");
    } catch (failure) { setError(failure?.message || "DOCX export failed."); }
  };

  return <main className="eylo-page mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
    <section className="min-w-0 space-y-5">
      <header><p className="eylo-eyebrow">Private career workspace</p><h1 className="eylo-page-heading">CV Builder</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Create and revise a structured CV. Saved drafts are private Notes with version history. Review the exported document before sharing it.</p></header>
      {error && <p role="alert" className="rounded-lg border border-destructive p-3 text-sm">{error}</p>}{notice && <p role="status" className="text-sm text-primary">{notice}</p>}
      <form onSubmit={save} className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap gap-2"><button className={`${button} bg-primary text-primary-foreground`} disabled={busy || loading || !dirty}>Save private CV</button><button type="button" className={button} disabled={busy} onClick={() => { if (dirty && !window.confirm("Discard unsaved CV edits and start a new CV?")) return; draftRef.current = { ...EMPTY_CV }; setSelected(null); setDraft(draftRef.current); setError(""); setNotice(""); }}>New CV</button><button type="button" className={button} disabled={busy} onClick={exportPdf}>Export PDF</button><button type="button" className={button} disabled={busy} onClick={() => void exportDocx()}>Export DOCX</button></div>
        {fields.map(([key, label, type]) => <label key={key} className="block text-sm font-medium">{label}{type === "textarea" ? <textarea className={control} rows={key === "summary" ? 4 : 6} maxLength={12000} value={draft[key]} onChange={(event) => setDraft((current) => { const next = { ...current, [key]: event.target.value }; draftRef.current = next; return next; })} /> : <input className={control} type={type} maxLength={key === "name" ? 160 : 254} value={draft[key]} onChange={(event) => setDraft((current) => { const next = { ...current, [key]: event.target.value }; draftRef.current = next; return next; })} />}</label>)}
      </form>
      <section aria-label="CV preview" className="rounded-2xl border border-border bg-card p-5"><h2 className="text-lg font-semibold">Preview</h2><pre className="mt-3 whitespace-pre-wrap break-words text-sm">{cvPlainText(draft)}</pre></section>
      <Link className="inline-flex min-h-11 items-center text-sm text-primary underline" to="/workspace/careers">Back to career search</Link>
    </section>
    <aside className="h-fit rounded-2xl border border-border bg-card p-4"><h2 className="font-semibold">Saved CVs</h2>{loading ? <p role="status" className="mt-3 text-sm">Loading saved CVs…</p> : saved.length ? <ul className="mt-2 divide-y divide-border">{saved.map((note) => <li key={note.id} className="flex items-center gap-2 py-2"><button type="button" className="min-h-10 min-w-0 flex-1 truncate text-left text-sm text-primary underline" onClick={() => open(note)}>{parseCvNote(note)?.name || note.title}</button><button type="button" className="min-h-10 px-2 text-xs text-destructive" disabled={busy} onClick={() => void remove(note)}>Delete</button></li>)}</ul> : <p className="mt-3 text-sm text-muted-foreground">No saved CVs yet.</p>}{selected && <p className="mt-3 text-xs text-muted-foreground">Editing saved version · Updates use compare-and-set and retain prior note versions.</p>}</aside>
  </main>;
}
