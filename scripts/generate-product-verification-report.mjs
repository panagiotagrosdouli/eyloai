import { generateDashboard } from './generate-eylo-ultimate-dashboard.mjs';

await generateDashboard(process.argv.includes('--check'));
