import assert from "node:assert/strict";
import test from "node:test";
import {
  DIRECTORY,
  FEATURED_PRODUCT_SLUGS,
  PUBLIC_CATALOG_EXCLUSIONS,
  PUBLIC_DIRECTORY,
} from "../src/lib/product-directory.mjs";

test("the public directory is a curated view of the complete signed-in catalog", () => {
  assert.equal(DIRECTORY.length, 71);
  assert.ok(PUBLIC_DIRECTORY.length < DIRECTORY.length);
  assert.ok(PUBLIC_DIRECTORY.length >= FEATURED_PRODUCT_SLUGS.length);
  assert.deepEqual(
    FEATURED_PRODUCT_SLUGS.filter((slug) => !PUBLIC_DIRECTORY.some((item) => item.slug === slug)),
    [],
  );
});

test("restricted and experimental workflows stay out of public product discovery", () => {
  const publicSlugs = new Set(PUBLIC_DIRECTORY.map((item) => item.slug));
  for (const slug of [
    "admin",
    "developer",
    "data-lab",
    "grant-builder",
    "institution",
    "pitch-deck",
    "research-landscape",
    "scenario-planner",
    "voice-workspace",
  ]) {
    assert.ok(PUBLIC_CATALOG_EXCLUSIONS.has(slug), `${slug} remains explicitly reviewed`);
    assert.ok(!publicSlugs.has(slug), `${slug} is not publicly promoted`);
  }
  assert.ok(PUBLIC_DIRECTORY.every((item) => !String(item.href || "").startsWith("/labs/")));
});
