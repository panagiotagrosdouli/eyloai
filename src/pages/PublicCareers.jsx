import SkipToContent from '@/components/SkipToContent';
import '@/pages/landing.css';
import React from 'react';
import { Link } from 'react-router-dom';
import BrandLogo from '@/components/brand/BrandLogo';
import LanguageSelect from '@/components/marketing/LanguageSelect';
import ThemeToggle from '@/components/marketing/ThemeToggle';
import { PublicCareerSearch } from './Careers';

export default function PublicCareers() {
  return (
    <div className="eylo-company min-h-screen bg-[var(--company-surface)] text-[var(--company-ink)]">
      <SkipToContent />
      <header className="sticky top-0 z-30 border-b border-[var(--company-border)] bg-[var(--company-surface)] shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex min-h-[76px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-9">
          <Link to="/" aria-label="EYLO company homepage">
            <BrandLogo brand="eylo" size="nav" priority />
          </Link>
          <nav aria-label="Public navigation" className="flex flex-wrap items-center justify-end gap-3 text-sm font-medium">
            <Link to="/discover" className="hidden text-[var(--company-muted)] hover:underline sm:inline">Research discovery</Link>
            <Link to="/find-researchers" className="hidden text-[var(--company-muted)] hover:underline sm:inline">Researchers</Link>
            <LanguageSelect className="is-compact" /><ThemeToggle />
            <Link to="/login?from=%2Fcareers" className="inline-flex min-h-11 items-center rounded-xl company-primary px-4 py-2.5 font-semibold text-white">Log in</Link>
          </nav>
        </div>
      </header>
      <div id="main-content" tabIndex={-1} className="scroll-mt-24"><PublicCareerSearch /></div>
      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-[var(--company-border)] px-5 py-6 text-xs text-[var(--company-muted)] sm:px-9">
        <span>© {new Date().getFullYear()} EYLO</span>
        <Link to="/" className="hover:underline">About EYLO</Link>
      </footer>
    </div>
  );
}
