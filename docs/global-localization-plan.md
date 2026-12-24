# Global localization acceptance plan

English is the default interface language. Interface translation availability and EYRA response language support are separate capabilities.

## Release requirements
- Inventory user-facing strings across public pages, authentication, workspace, every product, errors, notifications and exports.
- Use stable message keys, parameter interpolation, locale-aware pluralization, dates and numbers; never translate identifiers, DOI or source titles silently.
- Preserve EYLO and EYRA artwork and brand names.
- Persist an explicit language choice; provide English fallback for missing messages. Do not send language preferences to external services unnecessarily.
- Enable a locale only after its advertised surfaces are translated and reviewed by competent speakers.
- Test keyboard navigation, text expansion, mobile layouts, bidirectional text and RTL layouts, including scientific notation and mixed-script citations.
- Test login, registration, recovery, protected navigation and every product workflow in each advertised interface locale.
- Verify EYRA response language separately using representative native-script, mixed-language and transliterated requests.
- Verify PDF font coverage, text extraction and document exports for each advertised locale.

## Merge gate
Keep localization changes in draft until implementation and relevant automated checks are complete. Do not claim universal language coverage or production readiness from a locale registry alone. Record unsupported locales and incomplete surfaces explicitly.

Current scope: English-only interface locale registry and fallback tests. Translation catalogs, UI integration, persistence, RTL and export acceptance remain outstanding.
