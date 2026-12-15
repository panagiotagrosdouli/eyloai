import { DIRECTORY } from '../src/lib/product-directory.mjs';
import { PROJECT_TOOLS } from '../server/eyra-tool-registry.mjs';
import { buildToolCoverage } from '../server/eyra-tool-coverage.mjs';
console.log(JSON.stringify(buildToolCoverage(DIRECTORY,PROJECT_TOOLS),null,2));
