// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { contextualToolPath } from "@/lib/product-destinations.mjs";
import { useLocation, useNavigate } from 'react-router-dom';
import { DIRECTORY, toolHref, directoryKeywordsByPath, scoreNavigationSearch } from '@/lib/product-directory.mjs';
import { selectCommandReturnFocus } from '@/lib/navigation/command-focus.mjs';
import useUniversalSearch from '@/hooks/useUniversalSearch';
import {
  BookOpen, FolderOpen, History, Lightbulb, Plus, Search,
  Settings, Sparkles, Users, Video, X, Award,
} from 'lucide-react';

const COMMANDS = [
  { group: 'Navigate', label: 'Home', path: '/home', icon: Search, keywords: 'start' },
  { group: 'Navigate', label: 'All tools', path: '/tools', icon: Search, keywords: 'directory discover browse features' },
  { group: 'Navigate', label: 'Discover research', path: '/search', icon: Search, keywords: 'papers literature' },
  { group: 'Navigate', label: 'Learn', path: '/learn', icon: BookOpen, keywords: 'study lessons' },
  { group: 'Navigate', label: 'My workspace search', path: '/workspace/search', icon: Search, keywords: 'authorized notes saved files tasks' },
  { group: 'Navigate', label: 'Projects', path: '/projects', icon: FolderOpen, keywords: 'search project' },
  { group: 'Navigate', label: 'Library', path: '/library', icon: BookOpen, keywords: 'saved papers evidence' },
  { group: 'Navigate', label: 'Funding', path: '/opportunities', icon: Award, keywords: 'grants' },
  { group: 'Navigate', label: 'Researchers', path: '/researchers', icon: Users, keywords: 'people authors' },
  { group: 'Navigate', label: 'Meetings', path: '/meetings', icon: Video, keywords: 'notes decisions' },
  { group: 'Navigate', label: 'Search history', path: '/history', icon: History, keywords: 'previous searches' },
  { group: 'Navigate', label: 'Settings', path: '/settings', icon: Settings, keywords: 'preferences' },
  { group: 'Actions', label: 'Does the evidence agree?', path: '/evidence-check', icon: Plus, keywords: 'consensus support contradict claim συμφωνούν αντικρούουν' },
  { group: 'Actions', label: 'Ask your PDFs', path: '/pdf', icon: Plus, keywords: 'pdf read chat ocr scan extract compare ανάγνωση σάρωση' },
  { group: 'Actions', label: 'Write a paper', path: '/documents/new?template=paper', icon: Plus, keywords: 'manuscript cite references bibliography word άρθρο παραπομπές' },
  { group: 'Actions', label: 'New document', path: '/documents/new', icon: Plus, keywords: 'create write draft' },
  { group: 'Actions', label: 'New note', path: '/notes?new=1', icon: Plus, keywords: 'create notes' },
  { group: 'Actions', label: 'New task', path: '/life?new=1', icon: Plus, keywords: 'create tasks' },
  { group: 'Actions', label: 'Prepare literature review', path: '/literature-review', icon: BookOpen, keywords: 'research evidence screening' },
  { group: 'Actions', label: 'New project', path: '/projects?new=1', icon: Plus, keywords: 'create' },
  { group: 'Actions', label: 'New search', path: '/home', icon: Search, keywords: 'discover literature evidence' },
  { group: 'Actions', label: 'Save an idea', path: '/ideas?new=1', icon: Lightbulb, keywords: 'capture' },
  { group: 'Intelligence', label: 'Ask EYRA', action: 'eyra', icon: Sparkles, keywords: 'ai assistant reason EYLO Agent EYLO AI Workspace Command Center' },
];

// Keep the curated quick actions first; discover the full canonical directory when searching.
const existingPaths = new Set(COMMANDS.map(item => item.path).filter(Boolean));
const keywordsByPath = directoryKeywordsByPath(DIRECTORY);
const commandKeywords = item => [item.keywords, keywordsByPath.get(item.path)].filter(Boolean).join(' ');
const directoryCommands = DIRECTORY.filter(item => item.slug !== 'eyra' && !existingPaths.has(toolHref(item))).map(item => ({
  group: 'Tools', label: String(item.title), path: toolHref(item), action: undefined, icon: BookOpen,
  keywords: [item.category, item.description, item.slug].join(' '),
}));
const uniqueDirectoryCommands = directoryCommands.filter((item, index, list) =>
  list.findIndex(other => other.path === item.path) === index);

export default function GlobalCommandCenter({ open, onClose, aiAvailable }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);
  const returnFocusRef = useRef(null);
  const closeReasonRef = useRef('dismiss');
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const universalSearch = useUniversalSearch();

  useEffect(() => { if (open) setQuery(''); }, [open]);

  const selectCommand = command => {
    const opensEyra = command.action === 'eyra';
    if (opensEyra && !aiAvailable) return;
    closeReasonRef.current = opensEyra ? 'handoff' : 'navigate';
    onClose(!opensEyra);
    if (opensEyra) {
      window.dispatchEvent(new CustomEvent('eylo:open-eyra', { detail: { draft: query.trim() } }));
      return;
    }
    navigate(contextualToolPath(command.path, pathname));
  };
  const searchActions = query.trim().length >= 2
    ? [
      { group: 'Search this', label: 'Search research', path: `/search?q=${encodeURIComponent(query.trim())}`, icon: Search },
      { group: 'Search this', label: 'Search my workspace', path: `/workspace/search?q=${encodeURIComponent(query.trim())}`, icon: Search },
      { group: 'Search this', label: 'Search projects', path: `/projects?q=${encodeURIComponent(query.trim())}`, icon: FolderOpen },
      { group: 'Search this', label: 'Search Library', path: `/library?q=${encodeURIComponent(query.trim())}`, icon: BookOpen },
      { group: 'Search this', label: 'Find researchers', path: `/researchers?q=${encodeURIComponent(query.trim())}`, icon: Users },
      { group: 'Search this', label: 'Search funding', path: `/opportunities?q=${encodeURIComponent(query.trim())}`, icon: Award },
      { group: 'Search this', label: 'Search meetings', path: `/meetings?q=${encodeURIComponent(query.trim())}`, icon: Video },
      { group: 'Search this', label: 'Search history', path: `/history?q=${encodeURIComponent(query.trim())}`, icon: History },
    ]
    : [];
  const savedResults = query.trim().length >= 2 ? universalSearch.results.slice(0, 8).map(result => ({
    ...result,
    group: 'Saved records',
    label: result.title || result.name || result.front || 'Untitled record',
    path: result.route,
    icon: Search,
  })) : [];

  const availableCommands = query.trim() ? [...COMMANDS, ...uniqueDirectoryCommands] : COMMANDS;
  return (
    <Dialog.Root open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm" />
        <Dialog.Content aria-modal="true"
          className="pointer-events-none fixed inset-0 z-[101] flex h-dvh max-h-[100dvh] w-full flex-col overflow-hidden rounded-none border border-border bg-popover shadow-2xl shadow-black/50 sm:pointer-events-auto sm:left-1/2 sm:top-[min(12dvh,6rem)] sm:inset-y-auto sm:h-auto sm:max-h-[min(80dvh,42rem)] sm:w-[calc(100%-2rem)] sm:max-w-xl sm:-translate-x-1/2 sm:rounded-2xl"
          onOpenAutoFocus={event => {
            returnFocusRef.current = document.activeElement;
            closeReasonRef.current = 'dismiss';
            if (inputRef.current) {
              event.preventDefault();
              inputRef.current.focus();
            }
          }}
          onCloseAutoFocus={event => {
            event.preventDefault();
            if (closeReasonRef.current === 'handoff') return;
            const target = selectCommandReturnFocus({
              reason: closeReasonRef.current,
              opener: returnFocusRef.current,
              triggers: Array.from(document.querySelectorAll('[data-eylo-command-trigger]')),
              main: document.getElementById('main-content'),
            });
            target?.focus({ preventScroll: true });
          }}>
        <Dialog.Title className="sr-only">EYLO command center</Dialog.Title>
        <Dialog.Description className="sr-only">Search tools and workspace destinations. Use the up and down arrow keys to select a result, Enter to open it, or Escape to close.</Dialog.Description>
        <Command label="EYLO command center" loop shouldFilter filter={scoreNavigationSearch} className="pointer-events-none flex min-h-0 flex-col sm:pointer-events-auto">
          <div className="flex shrink-0 items-center gap-3 border-b border-border px-3 sm:px-4">
            <Search size={17} className="shrink-0 text-muted-foreground" aria-hidden="true" />
            <CommandInput ref={inputRef} value={query} onValueChange={value => { setQuery(value); universalSearch.setQuery(value); }} placeholder="Search anything or jump to…" className="pointer-events-auto h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground" />
            <Dialog.Close type="button" aria-label="Close command center" className="pointer-events-auto grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><X size={15} aria-hidden="true" /></Dialog.Close>
          </div>
          <CommandList className="pointer-events-none min-h-0 flex-1 overflow-y-auto overscroll-contain max-h-none p-2 sm:pointer-events-auto [&_[cmdk-list-sizer]]:pointer-events-none">
            <CommandEmpty role="status" aria-live="polite" className="px-3 py-8 text-center text-sm text-muted-foreground">No matching actions.</CommandEmpty>
            {searchActions.length > 0 && (
              <CommandGroup heading="Search this" className="pointer-events-none mb-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground">
                {searchActions.map(item => {
                  const Icon = item.icon;
                  return <CommandItem key={item.label} value={`${item.label} ${query}`} onSelect={() => selectCommand(item)} className="pointer-events-auto flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm text-foreground aria-selected:bg-secondary aria-selected:text-foreground"><Icon size={15} className="text-muted-foreground" aria-hidden="true" />{item.label}<span className="ml-auto max-w-[55%] truncate text-xs text-muted-foreground">{query}</span></CommandItem>;
                })}
              </CommandGroup>
            )}
            {savedResults.length > 0 && <CommandGroup heading="Saved records" className="pointer-events-none mb-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground">
              {savedResults.map(item => <CommandItem key={`saved-${item.type}-${item.id}`} value={`${item.label} ${item.searchable || ''}`} onSelect={() => selectCommand(item)} className="pointer-events-auto flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm text-foreground aria-selected:bg-secondary aria-selected:text-foreground"><Search size={15} className="text-muted-foreground" aria-hidden="true" /><span className="flex-1 truncate">{item.label}</span><span className="text-xs text-muted-foreground">{item.type}</span></CommandItem>)}
            </CommandGroup>}
            {['Navigate', 'Actions', 'Intelligence', ...(query.trim() ? ['Tools'] : [])].map(group => (
              <CommandGroup key={group} heading={group} className="pointer-events-none mb-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground">
                {availableCommands.filter(item => item.group === group).map(item => {
                  const Icon = item.icon;
                  return (
                    <CommandItem key={`${item.group}-${item.label}`} value={`${item.label} ${commandKeywords(item)}`} onSelect={() => selectCommand(item)} disabled={item.action === 'eyra' && !aiAvailable} className="pointer-events-auto flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm text-foreground aria-selected:bg-secondary aria-selected:text-foreground aria-disabled:cursor-not-allowed aria-disabled:opacity-50">
                      <Icon size={15} className="text-muted-foreground" aria-hidden="true" />
                      <span className="flex-1">{item.label}</span>
                      {item.action === 'eyra' && !aiAvailable && <span className="text-xs text-muted-foreground">Unavailable</span>}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
          <div className="hidden shrink-0 items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted-foreground sm:flex">
            <span>Move with ↑ ↓ · Open with ↵</span><span className="font-mono">ESC</span>
          </div>
        </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
