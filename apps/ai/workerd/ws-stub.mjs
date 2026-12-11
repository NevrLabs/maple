// Nothing in `apps/ai` or `packages/*` imports `ws`; it arrives transitively and this runtime
// has no bare-specifier resolution, so it is aliased to an empty module.
export default {}
