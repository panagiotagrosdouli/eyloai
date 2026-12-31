import React, { useEffect, useState } from 'react';
import { commonsPhoto, findCampus, findPortrait, jobLogo, normalizeRor } from '@/lib/research-images.mjs';
import './research-photos.css';

function usePhoto(find, id) {
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    let active = true;
    setPhoto(null);
    if (id) void find(id).then(found => { if (active) setPhoto(found); });
    return () => { active = false; };
  }, [find, id]);
  return [photo, () => setPhoto(null)];
}

const Credit = ({ photo, of }) => (
  <a className="photo-credit" href={photo.page} target="_blank" rel="noopener noreferrer" aria-label={`Photo of ${of}: author and licence on Wikimedia Commons`}>Photo: Commons</a>
);

/** A university's own building, or a quiet field in the brand colour. */
export function CampusPhoto({ name, ror, imageUrl = '' }) {
  const own = commonsPhoto(imageUrl, 500);
  const [found, drop] = usePhoto(findCampus, own ? '' : normalizeRor(ror));
  const [failed, setFailed] = useState(false);
  const photo = failed ? null : own || found;
  return (
    <div className={photo?.logo ? 'campus-photo campus-logo' : 'campus-photo'}>
      {photo && <img src={photo.src} alt={name} loading="lazy" decoding="async" onError={() => { setFailed(true); drop(); }} />}
      {photo && <Credit photo={photo} of={name} />}
    </div>
  );
}

/** Where a paper comes from: the first author's institution, with its picture. */
export function PaperInstitution({ institution }) {
  const [photo, drop] = usePhoto(findCampus, normalizeRor(institution?.ror));
  if (!institution?.name) return null;
  return (
    <p className="paper-institution">
      {photo && <a className={photo.logo ? 'campus-logo' : undefined} href={photo.page} target="_blank" rel="noopener noreferrer" title="Photo: Wikimedia Commons" aria-label={`Photo of ${institution.name}: author and licence on Wikimedia Commons`}><img src={photo.src} alt="" loading="lazy" decoding="async" onError={drop} /></a>}
      <span>{institution.name}</span>
    </p>
  );
}

/** The employer's own logo, when its listing carries one. */
export function EmployerLogo({ item }) {
  const [failed, setFailed] = useState(false);
  const src = jobLogo(item.id);
  return src && !failed ? <img className="employer-logo" src={src} alt="" width="56" height="56" loading="lazy" decoding="async" onError={() => setFailed(true)} /> : null;
}

const initialsOf = name => String(name || '?').trim().split(/\s+/).filter((_, index, all) => index === 0 || index === all.length - 1).map(part => part[0]?.toUpperCase()).join('');

/** A small round photograph for lists; it opens its Commons page for author and licence. */
export function ResearcherAvatar({ person }) {
  const [portrait, drop] = usePhoto(findPortrait, person.orcid);
  if (!portrait) return <span className="researcher-avatar" aria-hidden="true">{initialsOf(person.name)}</span>;
  return (
    <a className="researcher-avatar" href={portrait.page} target="_blank" rel="noopener noreferrer" title="Photo: Wikimedia Commons" aria-label={`Photo of ${person.name}: author and licence on Wikimedia Commons`}>
      <img src={portrait.src} alt="" loading="lazy" decoding="async" onError={drop} />
    </a>
  );
}

/** The person in front of their university. Initials stand in when no photo is certain. */
export function ResearcherPhoto({ person }) {
  const [portrait, drop] = usePhoto(findPortrait, person.orcid);
  return (
    <div className="researcher-photo">
      <CampusPhoto name={person.affiliation_verified ? person.institution : 'University'} ror={person.institution_ror} />
      <div className="researcher-portrait">
        {portrait ? <img src={portrait.src} alt={person.name} loading="lazy" decoding="async" onError={drop} /> : <span aria-hidden="true">{initialsOf(person.name)}</span>}
      </div>
      {portrait && <Credit photo={portrait} of={person.name} />}
    </div>
  );
}
