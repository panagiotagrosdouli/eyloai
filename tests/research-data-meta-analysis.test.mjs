import test from 'node:test';
import assert from 'node:assert/strict';
import { researchCommonEffectMetaAnalysis, researchMetaAnalysisSensitivity, researchFunnelPlot, researchModifiedHartungKnapp, researchMetaAnalysisPredictionInterval, metaAnalysisInputTemplateCsv } from '../src/lib/research-data-meta-analysis.mjs';
const dataset = rows => ({ headers: ['study', 'effect', 'se'], rows });
const fit = (rows, extra = {}) => researchCommonEffectMetaAnalysis(dataset(rows), 'study', 'effect', 'se', { confirmed: true, minimumCellSize: 1, ...extra });
const close = (x, y) => assert.ok(Math.abs(x-y) < 1e-10);
test('equal precision estimates match analytical common-effect synthesis', () => {
  const r = fit([['a', 1, 1], ['b', 3, 1]]);
  assert.equal(r.available, true); close(r.effect, 2); close(r.standardError, Math.sqrt(0.5)); close(r.q, 2); close(r.iSquared, 50); close(r.lower, 2 - 1.959963984540054 / Math.sqrt(2));
});
test('unequal precision weights the more precise estimate', () => {
  const r = fit([['a', 1, 1], ['b', 3, 2]]);
  close(r.effect, 1.4); close(r.standardError, Math.sqrt(0.8)); close(r.q, 0.8); assert.equal(r.iSquared, 0);
});
test('fails closed on duplicate IDs, invalid cells, disclosure threshold and missing consent', () => {
  for (const rows of [[['a',1,1],['A',3,1]], [['a',1,0],['b',3,1]], [['a','',1],['b',3,1]], [['a',1,1]]]) assert.equal(fit(rows).available,false);
  const rows = [['a',1,1],['b',3,1]];
  assert.equal(fit(rows,{minimumCellSize:5}).available,false);
  assert.equal(fit(rows,{confirmed:false}).available,false);
});
test('numerical overflow and unresolvable uncertainty are not presented as success', () => {
  assert.equal(fit([['a',1e308,1],['b',-1e308,1]]).available,false);
  assert.equal(fit([['a',1,1e-200],['b',3,1e200]]).available,false);
});

test('DL estimates positive heterogeneity and matches a hand-calculated unequal-weight example', () => {
  const r = fit([['a', 1, 1], ['b', 5, 2]], { model: 'random-dl' });
  assert.equal(r.available, true);
  close(r.q, 3.2); close(r.tauSquared, 5.5);
  close(r.effect, 2.625); close(r.standardError, Math.sqrt(6.5 * 9.5 / 16));
  close(r.iSquared, 68.75);
});
test('zero heterogeneity reduces random-effects to common-effect estimate', () => {
  const rows = [['a', 1, 1], ['b', 1.5, 2], ['c', 1, 1]];
  const common = fit(rows), random = fit(rows, { model: 'random-dl' });
  assert.equal(random.tauSquared, 0);
  close(common.effect, random.effect); close(common.standardError, random.standardError);
});
test('random-effects uses same fail-closed data and confirmation boundaries', () => {
  assert.equal(fit([['a', 1, 1], ['a', 3, 1]], { model: 'random-dl' }).available, false);
  assert.equal(fit([['a', 1, 1], ['b', 3, 1]], { model: 'random-dl', confirmed: false }).available, false);
  assert.equal(fit([['a', 1, 1], ['b', 3, 1]], { model: 'unknown' }).available, false);
});

const sensitivity = (rows, extra = {}) => researchMetaAnalysisSensitivity(dataset(rows), 'study', 'effect', 'se', { confirmed: true, minimumCellSize: 1, ...extra });
test('leave-one-out reports analytical range and no study identifiers', () => {
  const r = sensitivity([['private-a', 1, 1], ['private-b', 3, 1], ['private-c', 5, 1]]);
  assert.equal(r.available, true); assert.equal(r.analyses, 3);
  close(r.minimumEffect, 2); close(r.maximumEffect, 4); close(r.maxAbsoluteShift, 1);
  assert.ok(!JSON.stringify(r).includes('private-'));
});
test('leave-one-out refits the random effects model and is order invariant', () => {
  const rows = [['a', 1, 1], ['b', 5, 2], ['c', 8, 1]];
  const options = { model: 'random-dl' };
  const expected = rows.map((_, i) => fit(rows.filter((_, j) => i !== j), options).effect);
  const r = sensitivity(rows, options), reversed = sensitivity([...rows].reverse(), options);
  close(r.minimumEffect, Math.min(...expected)); close(r.maximumEffect, Math.max(...expected));
  close(r.minimumEffect, reversed.minimumEffect); close(r.maximumEffect, reversed.maximumEffect);
});
test('leave-one-out respects confirmation, disclosure, duplicates and work bound', () => {
  const rows = [['a',1,1], ['b',3,1], ['c',5,1]];
  for (const settings of [{confirmed:false}, {minimumCellSize:3}]) assert.equal(sensitivity(rows, settings).available,false);
  assert.equal(sensitivity(rows.slice(0,2)).available,false);
  assert.equal(sensitivity([rows[0],rows[0],rows[2]]).available,false);
  assert.equal(sensitivity(Array.from({length:101},(_,i)=>[String(i),i,1])).available,false);
});

const funnel = (rows, extra = {}) => researchFunnelPlot(dataset(rows), 'study', 'effect', 'se', { confirmed: true, showStudyLevel: true, minimumCellSize: 1, ...extra });
const funnelRows = Array.from({length:10},(_,i)=>['secret-'+i, i-4, i+1]);
test('funnel maps effect to horizontal and increasing SE downward without identifiers', () => {
  const r = funnel(funnelRows);
  assert.equal(r.available,true); assert.equal(r.points.length,10);
  close(r.points[0].x,0); close(r.points[9].x,1); close(r.points[0].y,0.1); close(r.points[9].y,1);
  close(r.referenceEffect,fit(funnelRows).effect);
  assert.ok(!JSON.stringify(r).includes('secret-'));
  assert.match(r.limitation,/No formal test/);
});
test('funnel fails closed for unapproved display, small sample, and invalid studies', () => {
  assert.equal(funnel(funnelRows,{showStudyLevel:false}).available,false);
  assert.equal(funnel(funnelRows,{confirmed:false}).available,false);
  assert.equal(funnel(funnelRows.slice(0,9)).available,false);
  assert.equal(funnel([...funnelRows.slice(0,9),funnelRows[0]]).available,false);
  assert.equal(funnel(funnelRows.map(([id,e])=>[id,e,1])).available,false);
  assert.equal(funnel(funnelRows.map(([id,,se])=>[id,1,se])).available,false);
});
test('funnel reference follows selected random-effects synthesis', () => {
  const r = funnel(funnelRows,{model:'random-dl'});
  assert.equal(r.available,true); close(r.referenceEffect,fit(funnelRows,{model:'random-dl'}).effect);
});


test('Paule–Mandel is available through the synthesis contract and retains consent boundaries', () => {
  const rows = [['a', 1, 1], ['b', 5, 2]];
  const r = fit(rows, { model: 'random-pm' });
  assert.equal(r.available, true);
  assert.equal(r.model, 'random-pm');
  assert.ok(Math.abs(r.tauSquared - 5.5) < 1e-8);
  assert.ok(Math.abs(r.effect - 2.625) < 1e-8);
  assert.match(r.method, /Paule–Mandel/);
  assert.equal(fit(rows, { model: 'random-pm', confirmed: false }).available, false);
});


// Critical values from independent SciPy 1.17.0; pooled effects, DL/PM tau²
// and variance factors independently recomputed from statsmodels 0.14.6.
// This tests the numerical interval contract, not the UI library import.
test('modified Hartung–Knapp interval agrees with independent DL and PM reference cases', () => {
  const cases = [
    [[1,5],[1,2],'random-dl',.95,12.706204736174694,1,1.9645292056877142,-22.336710297662744,27.586710297662744],
    [[.2,.8,1.3,-.4,2.1],[.3,.5,.4,.7,.25],'random-pm',.90,2.1318467863266495,1,.42796291054322266,-.022728445507449013,1.8019742655096882],
    [[1,1.5,1],[1,2,1],'random-dl',.99,9.924843200918287,.027777777777777776,.6666666666666666,-5.56100657838997,7.67211768950108],
    [[1.4,-2,-1.1,-1.1,-3.6],[1,.5,1.1,.5,1.5],'random-dl',.95,2.7764451051977934,1.3454019552600753,.7110152296684411,-3.156716378324023,.791473129944033],
  ];
  for (const [effects, errors, model, confidenceLevel, critical, factor, adjustedSe, lower, upper] of cases) {
    const rows = effects.map((effect, i) => ['private-'+i,effect,errors[i]]);
    let calls = 0;
    const r = researchModifiedHartungKnapp(dataset(rows), 'study', 'effect', 'se', { confirmed:true, minimumCellSize:1, model, confidenceLevel }, (p, df) => {
      calls++; close(p, (1+confidenceLevel)/2); assert.equal(df,effects.length-1); return critical;
    });
    assert.equal(r.available,true); assert.equal(calls,1);
    for (const [actual, expected] of [[r.scaleFactor,factor],[r.adjustedFactor,Math.max(1,factor)],[r.standardError,adjustedSe],[r.lower,lower],[r.upper,upper]]) assert.ok(Math.abs(actual-expected)<1e-8);
    const primary = fit(rows,{model,confidenceLevel});
    assert.ok(r.lower < primary.lower && r.upper > primary.upper);
    assert.ok(!JSON.stringify(r).includes('private-'));
  }
});
test('modified Hartung–Knapp rejects common model, invalid inputs, missing consent and invalid quantile', () => {
  const rows = [['a',1,1],['b',5,2]];
  const calc = (options = {}, quantile = () => 12.706204736174694, input = rows) => researchModifiedHartungKnapp(dataset(input), 'study', 'effect', 'se', {confirmed:true, minimumCellSize:1, model:'random-dl', ...options}, quantile);
  for (const options of [{model:'common'},{confirmed:false},{minimumCellSize:5}]) assert.equal(calc(options).available,false);
  for (const q of [null,()=>NaN,()=>0,()=>{throw Error('fixture')}]) assert.equal(calc({},q).available,false);
  assert.equal(calc({},undefined,[rows[0],rows[0]]).available,false);
});


test('nominal funnel limits follow the selected pooled estimate and preserve all points', () => {
  for (const model of ['common', 'random-dl', 'random-pm']) {
    const r = funnel(funnelRows, { model, showReferenceLimits: true });
    assert.equal(r.available, true, model);
    const limits = r.referenceLimits;
    assert.equal(limits.multiplier, 1.96);
    close(limits.lower, r.referenceEffect - 1.96 * r.maximumSe);
    close(limits.upper, r.referenceEffect + 1.96 * r.maximumSe);
    assert.ok(limits.lowerX >= 0 && limits.lowerX < r.referenceX);
    assert.ok(limits.upperX <= 1 && limits.upperX > r.referenceX);
    for (const point of r.points) {
      assert.ok(point.x >= 0 && point.x <= 1);
      close(r.minimumEffect + point.x * (r.maximumEffect - r.minimumEffect), point.effect);
    }
    assert.ok(!JSON.stringify(r).includes('secret-'));
  }
});

test('funnel reference limits remain opt-in in the numerical contract and cannot bypass consent', () => {
  assert.equal(funnel(funnelRows).referenceLimits, null);
  assert.equal(funnel(funnelRows, { showReferenceLimits: true, showStudyLevel: false }).available, false);
  assert.equal(funnel(funnelRows.slice(0, 9), { showReferenceLimits: true }).available, false);
});


test('synthesis rejects coerced values and ambiguous headers across supported models', () => {
  for (const model of ['common','random-dl','random-pm']) {
    for (const row of [[['a'],1,1],[{},1,1],[true,1,1],[Infinity,1,1],['a',[1],1],['a',1,[1]],['a',true,1],['a',1,{toString:()=> '1'}]]) {
      assert.equal(fit([row,['b',3,1]],{model}).available,false);
    }
    const rows=[['a',1,1],['b',3,1]];
    for (const headers of [['study','effect','se','effect'],['study','effect','se',''],['study','effect','se',' se'],['study','effect','se',null]]) {
      assert.equal(researchCommonEffectMetaAnalysis({headers,rows:rows.map(row=>[...row,''])},'study','effect','se',{confirmed:true,minimumCellSize:1,model}).available,false);
    }
    const valid=fit([[1,'1','1'],[2,3,1]],{model});
    assert.equal(valid.available,true);
    close(valid.effect,2);
  }
});
test('study-level transfer template is empty and explicitly preserves a source location column', () => {
  assert.equal(metaAnalysisInputTemplateCsv(),'study_id,effect,se,source_location\r\n');
});

// Independent analytical equal-weight examples; t(4) 0.975 quantile from SciPy.
test('random-effects prediction interval matches analytical DL and PM examples', () => {
  const critical = 2.7764451051977934;
  for (const model of ['random-dl','random-pm']) {
    const rows = Array.from({length:5},(_,i)=>['private-'+i,i,1]);
    const options={confirmed:true,minimumCellSize:1,model};
    const r=researchMetaAnalysisPredictionInterval(dataset(rows),'study','effect','se',options,(p,df)=>{
      close(p,.975);assert.equal(df,4);return critical;
    });
    assert.equal(r.available,true);
    for(const [actual,expected] of [[r.effect,2],[r.tauSquared,1.5],[r.predictionScale,Math.sqrt(2)],[r.lower,-1.9264863229551143],[r.upper,5.926486322955114]]) assert.ok(Math.abs(actual-expected)<1e-8);
    assert.ok(!JSON.stringify(r).includes('private-'));
    const zero=researchMetaAnalysisPredictionInterval(dataset(rows.map(([id,,se])=>[id,1,se])),'study','effect','se',options,()=>critical);
    assert.equal(zero.available,true);assert.equal(zero.tauSquared,0);close(zero.lower,-.24166399820376405);close(zero.upper,2.241663998203764);
  }
});
test('prediction interval requires five studies, consent, valid model and quantile',()=>{
  const rows=Array.from({length:5},(_,i)=>['s'+i,i,1]);
  const calc=(extra={},q=()=>2.7764451051977934,input=rows)=>researchMetaAnalysisPredictionInterval(dataset(input),'study','effect','se',{confirmed:true,minimumCellSize:1,model:'random-dl',...extra},q);
  for(const opts of [{confirmed:false},{model:'common'},{minimumCellSize:10}])assert.equal(calc(opts).available,false);
  for(const q of [null,()=>NaN,()=>0,()=>{throw Error('fixture')}])assert.equal(calc({},q).available,false);
  assert.equal(calc({},undefined,rows.slice(0,4)).available,false);
  assert.equal(calc({},undefined,[...rows.slice(0,4),rows[0]]).available,false);
});


test('synthesis rejects nonzero effect text that underflows to zero but preserves genuine zero', () => {
  for (const model of ['common', 'random-dl', 'random-pm']) {
    for (const effect of ['1e-400', '-1e-400', '0.0001e-400', '9e999']) {
      assert.equal(fit([['a', effect, '1'], ['b', '2', '1']], { model }).available, false);
    }
    for (const effect of ['0', '-0.000', '0e-400', '+0.00E999']) {
      const result = fit([['a', effect, '1'], ['b', '0', '1']], { model });
      assert.equal(result.available, true);
      close(result.effect, 0);
      close(result.standardError, Math.sqrt(0.5));
    }
    assert.equal(fit([['a', '0', '1e-400'], ['b', '2', '1']], { model }).available, false);
    assert.equal(sensitivity([['a', '1e-400', '1'], ['b', '2', '1'], ['c', '3', '1']], { model }).available, false);
    assert.equal(funnel(funnelRows.map((row, i) => i === 0 ? [row[0], '-1e-400', row[2]] : row), { model }).available, false);
  }
});

test('primary confidence interval rejects one-sided floating-point rounding collapse', () => {
  const rows = [['a', 1, 6e-17], ['b', 1, 6e-17]];
  for (const model of ['common', 'random-dl', 'random-pm']) {
    assert.equal(fit(rows, {model}).available, false, model);
    const valid = fit([['a',1,1e-12],['b',1,1e-12]], {model});
    assert.equal(valid.available, true, model);
    assert.ok(valid.lower < valid.effect && valid.effect < valid.upper);
  }
});
