import { statSync } from 'node:fs';
import { DIRECTORY } from '../src/lib/product-directory.mjs';
import { PRODUCT_DESTINATIONS } from '../src/lib/product-destinations.mjs';

function indexProducts(items, label) {
  const index = new Map();
  for (const item of items) {
    const { id } = item;
    if (!Number.isInteger(id) || id < 1 || id > 77 || index.has(id)) {
      throw new Error(`${label} has an invalid or duplicate product ID: ${id}`);
    }
    index.set(id, item);
  }
  if (index.size !== 77) throw new Error(`${label} must include all 77 product IDs`);
  return index;
}

function checkFiles(id, paths, kind, folders) {
  if (!Array.isArray(paths) || !paths.length) throw new Error(`Product ${id} lacks ${kind} files`);
  for (const path of paths) {
    if (typeof path !== 'string' || path.includes('\\') || !folders.includes(path.split('/')[0])
      || path.split('/').some(part => !part || part === '.' || part === '..')
      || !statSync(path, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Product ${id} has a missing or invalid ${kind} file: ${path}`);
    }
  }
}

export function validateProductInventory(products, destinations = PRODUCT_DESTINATIONS) {
  const registry = indexProducts(destinations.map(([id, name, slug]) => ({ id, name, slug })), 'Registry');
  const matrix = indexProducts(products, 'Matrix');
  for (const [id, product] of matrix) {
    const { name, slug } = registry.get(id);
    if (name !== product.name || !DIRECTORY.some(item => item.slug === slug)) {
      throw new Error(`Product ${id} does not match the directory or registry`);
    }
    checkFiles(id, product.source_files, 'source', ['src', 'server', 'api', 'supabase']);
    checkFiles(id, product.automated_test_files, 'test', ['tests']);
    // Embedded features may share a host and declare no standalone routes.
    if (!Array.isArray(product.declared_routes)) throw new Error(`Missing route list for product ${id}`);
    if (product.declared_routes.length) checkFiles(id, product.declared_routes.map(row => row.source), 'route', ['src']);
  }
}
