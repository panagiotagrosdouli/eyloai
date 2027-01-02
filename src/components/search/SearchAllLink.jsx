import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';

export default function SearchAllLink({ term = '', className = '' }) {
  const [params] = useSearchParams();
  const value = term || params.get('q') || '';
  const href = value ? `/workspace/search?q=${encodeURIComponent(value)}` : '/workspace/search';
  return <Link to={href} className={`inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-primary hover:underline ${className}`}>Search all of EYLO <ArrowRight size={13} aria-hidden="true" /></Link>;
}
