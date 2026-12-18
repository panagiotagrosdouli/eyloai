import { readFile, writeFile } from 'node:fs/promises';
import { independentTemplate, compareReviews, finalizeReviews } from './lib/discovery-independent-review.mjs';

const [mode, snapshotPath, ...args] = process.argv.slice(2);
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const write = (path, payload) => writeFile(path, JSON.stringify(payload, null, 2) + '\n', { flag: 'wx' });
if (!snapshotPath || !({ template: 2, compare: 3, finalize: 4 }[mode] === args.length)) throw new Error('Usage: discovery-review.mjs template snapshot reviewer output | compare snapshot review-a review-b output | finalize snapshot review-a review-b adjudication output');
const snapshot = await read(snapshotPath);
if (mode === 'template') await write(args[1], independentTemplate(snapshot, args[0]));
else if (mode === 'compare') await write(args[2], compareReviews(snapshot, await read(args[0]), await read(args[1])));
else await write(args[3], finalizeReviews(snapshot, await read(args[0]), await read(args[1]), await read(args[2])));
