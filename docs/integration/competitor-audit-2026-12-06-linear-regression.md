# Competitive audit increment — Research Data Lab regression diagnostics

**Audit date:** 2026-12-06 (Europe/Athens)  
**Coverage:** Research Data Lab, one bounded capability review of 77 products. This is not a full competitive audit or product acceptance.

## Verified capability

The official statsmodels documentation defines the variance inflation factor (VIF) as the increase in coefficient-estimate variance associated with linear dependence among predictors. It computes VIF from the inverse predictor correlation matrix and presents VIF > 5 as one recommendation, not a universal rule: https://www.statsmodels.org/stable/generated/statsmodels.stats.outliers_influence.variance_inflation_factor.html

## EYLO implementation

The Research Data Lab OLS model now reports one VIF per included predictor, calculated from the inverse centered predictor correlation matrix already obtained by its numerically stable QR decomposition. The UI shows the values next to a plain-language limitation: VIF is descriptive, not a hypothesis test; no universal cutoff or automatic predictor-removal recommendation is applied. The reproducible regression CSV includes the values and the same cutoff disclosure.

## Verification and limits

- Unit fixture with predictor correlation 1/√2 gives VIF=2 for both predictors (1/(1-r²)); orthogonal predictors give VIF=1.
- Focused OLS regression tests cover the analytical fixture and CSV disclosure.
- Existing residual moment and classical Breusch–Pagan diagnostics remain as before; no claim is made that model assumptions are fully tested. Hosted acceptance remains open and no roadmap criterion is promoted.
