import { Fragment, useState } from 'react';
import { TRACE_FIELDS, traceSentences } from '@/lib/source-trace.mjs';
import './source-trace.css';

const OTHER_SOURCES = { title: 'Read from the title', index: 'Listed by the source index' };

/** An abstract beside what was read from it. Choosing a field points at its sentence. */
export default function SourceTrace({ summary, snapshot, labels = {} }) {
  const [active, setActive] = useState('');
  const sentences = traceSentences(summary, snapshot);
  const word = text => labels[text] || text;
  return (
    <div className="source-trace" data-active={active || undefined}>
      <p className="source-trace-text">
        {sentences.map((sentence, index) => sentence.kinds.length
          ? <Fragment key={index}><mark data-kind={sentence.kinds.includes(active) ? active : sentence.kinds[0]} data-on={sentence.kinds.includes(active) || undefined}>{sentence.text}</mark> </Fragment>
          : <span key={index}>{sentence.text} </span>)}
      </p>
      <ul className="source-trace-fields">
        {TRACE_FIELDS.map(({ kind, label }) => {
          const found = snapshot?.[kind];
          const position = sentences.findIndex(sentence => sentence.kinds.includes(kind)) + 1;
          if (!found) return <li key={kind} data-kind="none"><strong>{word(label)}</strong><span>{word('Not stated in the abstract')}</span></li>;
          const value = <><strong>{word(label)}</strong><span>{found.value}</span><small>{position ? `${word('Sentence')} ${position}` : word(OTHER_SOURCES[found.from] || 'Read from the abstract')}</small></>;
          return (
            <li key={kind} data-kind={kind}>
              {position
                ? <button type="button" aria-pressed={active === kind} onClick={() => setActive(current => current === kind ? '' : kind)}>{value}</button>
                : value}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
