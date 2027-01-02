// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import useUniversalSearch from '@/hooks/useUniversalSearch';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';

export default function SearchPalette({ open, onClose }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const search = useUniversalSearch();
  useEffect(() => { if (!open) { setQuery(''); search.setQuery(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const results = query.trim().length >= 2 ? search.results.slice(0, 16) : [];
  const select = result => { onClose?.(); navigate(result.route); };
  return <Dialog.Root open={open} onOpenChange={value => !value && onClose?.()}>
    <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm" /><Dialog.Content className="fixed inset-0 z-[101] flex h-dvh max-h-dvh w-full flex-col overflow-hidden border border-border bg-popover sm:left-1/2 sm:top-[12dvh] sm:h-auto sm:max-h-[80dvh] sm:w-[calc(100%-2rem)] sm:max-w-xl sm:-translate-x-1/2 sm:rounded-2xl" onOpenAutoFocus={event => { event.preventDefault(); inputRef.current?.focus(); }}>
      <Dialog.Title className="sr-only">Search all of EYLO</Dialog.Title><Dialog.Description className="sr-only">Use arrow keys to move, Enter to open, or Escape to close.</Dialog.Description>
      <Command label="Search all of EYLO" loop shouldFilter={false} className="flex min-h-0 flex-1 flex-col"><div className="flex items-center gap-3 border-b border-border px-4"><Search size={17} className="text-muted-foreground" aria-hidden="true" /><CommandInput ref={inputRef} value={query} onValueChange={value => { setQuery(value); search.setQuery(value); }} placeholder="Search anything you saved…" className="h-14 flex-1 bg-transparent text-base outline-none" /><Dialog.Close type="button" aria-label="Close search" className="grid min-h-11 min-w-11 place-items-center rounded-lg text-muted-foreground"><X size={15} aria-hidden="true" /></Dialog.Close></div><CommandList className="min-h-0 flex-1 overflow-y-auto p-2"><CommandEmpty className="px-3 py-8 text-center text-sm text-muted-foreground">No saved records.</CommandEmpty>{results.length > 0 && <CommandGroup heading="Saved records">{results.map(result => <CommandItem key={`${result.type}-${result.id}`} value={`${result.type} ${result.label} ${result.searchable}`} onSelect={() => select(result)} className="min-h-12 cursor-pointer rounded-lg px-3 aria-selected:bg-secondary"><span className="flex-1 truncate">{result.title || result.name || result.front || 'Untitled record'}</span><span className="text-xs text-muted-foreground">{result.label}</span></CommandItem>)}</CommandGroup>}</CommandList></Command>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
