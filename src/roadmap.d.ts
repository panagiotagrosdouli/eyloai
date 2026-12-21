declare module 'virtual:eylo-roadmap' {
  const snapshot: ReturnType<typeof import('./lib/product-engineering-status.mjs').buildProductEngineeringStatusSnapshot>;
  export default snapshot;
}
