import { fileURLToPath } from 'node:url';

// Resolve the installed CLI even when dependencies are hoisted above a worktree.
export const viteCli = fileURLToPath(new URL('./bin/vite.js', import.meta.resolve('vite/package.json')));
