import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = path => readFileSync(new URL('../src/'+path,import.meta.url),'utf8');
test('getting started is public and independent of AI and sign-in',()=>{
 const app=source('App.jsx'),start=source('pages/GettingStarted.jsx');
 assert.match(app,/path="\/start" element=\{<GettingStarted \/>}/);
 assert.match(start,/You do not need research or technical experience/);
 for(const route of ['/discover','/academics','/careers','/projects','/library','/company']) {
   assert.ok(start.includes("path:'"+route+"'") || start.includes('to="'+route+'"'),route);
 }
 assert.match(start,/No account needed to search/);
 assert.match(start,/Sign-in required for private work/);
 assert.match(start,/What if EYRA AI is unavailable/);
 assert.match(start,/aria-labelledby="start-title"/);
});
test('every visitor can find public discovery and key routes from the homepage and 404',()=>{
 const landing=source('pages/Landing.jsx'),notFound=source('lib/PageNotFound.jsx');
 assert.match(landing,/aria-label="Company navigation"/);
 for(const label of ['Products','Research','Opportunities','Company','Pricing','Log in','Get started']) assert.ok(landing.includes(label),label);
 assert.match(landing,/Start here — simple guide/);
 assert.match(landing,/aria-label="Mobile navigation"/);
 assert.match(landing,/to="\/discover"/);
 assert.match(landing,/role="search"/);
 assert.match(notFound,/to="\/start"/);
});

test('page crashes offer a safe public guide rather than trapping a beginner',()=>{
 const boundary=source('components/system/RouteErrorBoundary.jsx');
 assert.match(boundary,/to="\/start"/);
 assert.match(boundary,/Not sure where to go\? Start here/);
 assert.match(boundary,/hasError: false/);
});

test('public entry does not promise AI before its provider succeeds',()=>{
 const landing=source('pages/Landing.jsx');
 assert.doesNotMatch(landing,/Enter EYLO AI/);
 assert.match(landing,/Open EYRA/);
 assert.match(landing,/from=%2Fhome%3Feyra%3Dopen/);
 assert.match(landing,/role="search"/);
 assert.match(landing,/navigate\("\/discover\?q=" \+ encodeURIComponent\(q\)\)/);
 assert.match(landing,/EYRA availability depends on the current\s+service configuration/);
 assert.match(landing,/to="\/discover"/);
});

test('first-time guidance does not direct users to disabled contact delivery',()=>{
  const guide=source('pages/GettingStarted.jsx');
  assert.match(guide,/to="\/company"/);
  assert.match(guide,/Learn more about EYLO/);
  assert.doesNotMatch(guide,/Contact EYLO for help/);
});
