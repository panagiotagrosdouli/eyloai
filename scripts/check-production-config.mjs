import { diagnoseConfiguration } from '../server/configuration-diagnostics.mjs';

import { loadEnvironmentManifest, missingRequiredConfiguration, validateEnvironmentManifest } from '../server/environment-manifest.mjs';

const manifest = await loadEnvironmentManifest();
const report = diagnoseConfiguration();
report.manifest_errors = validateEnvironmentManifest(manifest, process.env);
report.missing_required = missingRequiredConfiguration(manifest, process.env);
if (report.decision === 'CONFIGURATION_PRESENT' && (report.manifest_errors.length || report.missing_required.length)) {
  report.decision = 'CONFIGURATION_INCOMPLETE';
}
console.log(JSON.stringify(report, null, 2));
process.exitCode = report.decision === 'CONFIGURATION_PRESENT' ? 0 : 1;
