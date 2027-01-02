import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Sparkles, BookOpen, ExternalLink, Check, Copy, BookmarkPlus } from 'lucide-react';
import { EyraOrb } from '@/components/brand/BrandLogo';
import { linkEyraCitations } from '@/lib/eyra-citation-ids.mjs';
import { describeEyraCitedEvidence } from '@/lib/eyra-evidence-status.mjs';

/** Accessible EYRA timeline presentation: evidence cards never claim full-text validation. */
export function TypingIndicator({ stage }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 15_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="flex items-center gap-3 px-1 py-3" role="status" aria-live="polite">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-primary/15 bg-primary/5 text-primary">
        <Sparkles size={16} />
      </div>
      <div className="flex gap-1 ml-1">
        {[0, 1, 2].map(i => (
          <div key={i} className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce motion-reduce:animate-none" style={{ animationDelay: `${i * 0.15}s` }} />
        ))}
      </div>
      <span className="text-sm text-muted-foreground">{stage === 'retrieving' ? 'Retrieving live evidence…' : 'Synthesizing a cited answer…'}{slow && ' This can take a minute or two when EYRA is busy. You can stop at any time.'}</span>
    </div>
  );
}

export function Message({ msg, onSave, onCopy, saved, copied, saving }) {
  const isEyra = msg.role === 'eyra';
  const linked = isEyra ? describeEyraCitedEvidence(msg.sources) : null;
  const people = linked?.items.filter(source => /^R\d/.test(source.id)) || [];
  const citedEvidence = people.length ? describeEyraCitedEvidence(msg.sources.filter(source => !/^R\d/.test(source?.id))) : linked;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`flex w-full min-w-0 gap-3 sm:gap-4 ${isEyra ? '' : 'flex-row-reverse'}`}
    >
      {isEyra ? (
        <EyraOrb className="mt-0.5 h-9 w-9 shadow-sm shadow-primary/15" />
      ) : (
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-secondary/70">
          <span className="text-[10px] font-bold text-muted-foreground">You</span>
        </div>
      )}
      <div className={`min-w-0 max-w-[calc(100%_-_3rem)] sm:max-w-[86%] ${isEyra ? 'w-full' : 'items-end flex flex-col'}`}>
        {isEyra && (
          <div className="mb-2 flex items-center gap-2">
            <p className="text-xs font-bold tracking-wide text-foreground">EYRA</p>
            {msg.mode && (
              <span className="rounded-full border border-border/70 bg-secondary/50 px-2 py-0.5 text-[10px] font-semibold capitalize text-muted-foreground">{msg.mode}</span>
            )}
          </div>
        )}
        <div className={`premium-message ${isEyra ? 'premium-message-eyra' : 'premium-message-user'} w-full rounded-[20px] px-4 py-4 text-[15px] leading-7 sm:px-5 ${
          isEyra
            ? 'border border-border/60 bg-card/90 text-foreground shadow-sm'
            : 'bg-primary text-primary-foreground shadow-sm'
        }`}>
          {isEyra ? (
            <div translate="no" className="prose prose-sm max-w-none break-words prose-headings:text-foreground prose-headings:font-semibold prose-p:text-foreground prose-li:text-foreground prose-strong:text-primary prose-p:my-2 prose-p:leading-7 prose-ul:my-3 prose-h2:mb-2 prose-h2:text-base [&_table]:block [&_table]:overflow-x-auto [&_table]:text-sm [&_td]:min-w-32 [&_td]:border [&_td]:border-border [&_td]:p-2 [&_td]:align-top [&_th]:border [&_th]:border-border [&_th]:bg-secondary/50 [&_th]:p-2 [&_th]:text-left">
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> }}>{linkEyraCitations(msg.content, msg.sources)}</ReactMarkdown>
            </div>
          ) : (
            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
          )}
        </div>
        {isEyra && msg.retrievalAttempted && citedEvidence?.items.length === 0 && !/\[R\d/.test(msg.content) && (
          <p role="status" className="mt-2 max-w-full rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground">No retrieved records are linked to this answer. Scientific claims remain unverified; refine your question or check original sources.</p>
        )}
        {isEyra && citedEvidence?.items.length > 0 && (
          <section className="premium-source-panel mt-3 max-w-full rounded-2xl border border-border/60 bg-card/60 p-3 sm:p-4" aria-label="EYRA retrieved source records">
            <h3 className="mb-2 text-sm font-semibold text-foreground">Retrieved source records</h3>
            <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
              {citedEvidence.summary}
              {' '}Retrieved records are not independently verified; inspect the original evidence before relying on a scientific claim.
            </p>
            <div className="grid min-w-0 gap-2">
              {citedEvidence.items.slice(0, 8).map(source => (
                <a
                  key={source.id}
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${source.kind}: ${source.title}. ${source.scope}`}
                  aria-label={`${source.id} ${source.kind}: ${source.title}. ${source.scope}`}
                  className="flex min-h-11 min-w-0 max-w-full items-start gap-2 rounded-lg border border-border bg-background px-2 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <BookOpen size={13} className="mt-1 shrink-0" aria-hidden="true" />
                  <span>{source.id}</span>
                  <span className="min-w-0 flex-1 break-words text-muted-foreground">{source.title}</span>
                  <ExternalLink size={11} className="mt-1 shrink-0" aria-hidden="true" />
                </a>
              ))}
              {citedEvidence.items.length > 8 && (
                <span className="self-center px-2 py-1 text-xs text-muted-foreground">
                  +{citedEvidence.items.length - 8} more linked records
                </span>
              )}
            </div>
          </section>
        )}

        {people.length > 0 && (
          <section className="mt-3 max-w-full" aria-label="Researchers">
            <h3 className="mb-1 text-sm font-semibold text-foreground">Researchers</h3>
            <ul className="grid min-w-0 gap-x-4 sm:grid-cols-2">
              {people.map(person => (
                <li key={person.id} className="min-w-0 border-t border-border/60">
                  <a href={person.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 min-w-0 flex-col justify-center py-1.5 text-sm hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                    <span translate="no" className="font-semibold">{person.title}</span>
                    {person.meta && <span translate="no" className="break-words text-xs text-muted-foreground">{person.meta}</span>}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-1 px-1">
          <p className="mr-auto text-xs text-muted-foreground">
            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
          {isEyra && (
            <>
              <button
                type="button"
                onClick={() => onCopy(msg)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                aria-label="Copy EYRA response"
              >
                {copied ? <Check size={10} /> : <Copy size={10} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => onSave(msg)}
                disabled={saved || saving}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-70"
                aria-label="Save EYRA response to Idea Vault"
              >
                {saved ? <Check size={10} /> : <BookmarkPlus size={10} />}
                {saved ? 'Saved' : saving ? 'Saving…' : 'Save insight'}
              </button>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
}

