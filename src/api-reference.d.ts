// Served by the `apiReference` plugin in `src/lib/openapi.ts`.
declare module 'virtual:api-reference' {
  const reference: import('./lib/openapi').ApiReference;
  export default reference;
}

declare module 'virtual:api-reference/payload' {
  const payload: import('./lib/openapi').ApiPageProps['payload'];
  export default payload;
}
