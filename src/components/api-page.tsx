import type { ReactNode } from 'react';
import { createOpenAPIPage } from 'fumadocs-openapi/ui';
import { ResponseBody, ResponseExamples } from './response-codes';

// The default operation layout's detail column is `flex-1` and grows without bound; this caps it at a readable width with the code rail on the right.
// Slot order mirrors fumadocs-openapi 12.6.11's default, except the description sits under the heading; keep it in sync when bumping the package, since a new slot will not appear by itself.
function CentredLayout({ main, rail }: { main: ReactNode; rail: ReactNode }) {
  return (
    <div className="@container flex flex-col gap-y-4 @5xl:grid @5xl:grid-cols-[minmax(0,1fr)_minmax(0,680px)_minmax(0,1fr)] @5xl:items-start @5xl:gap-x-12">
      <div className="mx-auto w-full max-w-[680px] @5xl:col-start-2 @5xl:mx-0 @5xl:max-w-none">
        {main}
      </div>
      <div className="mx-auto flex w-full max-w-[680px] flex-col gap-5 @5xl:col-start-3 @5xl:mx-0 @5xl:w-[400px] @5xl:max-w-none @5xl:sticky @5xl:top-[calc(var(--fd-docs-row-1,2rem)+1rem)]">
        {rail}
      </div>
    </div>
  );
}

export const APIPage = createOpenAPIPage({
  // The restore action takes a raw gzip archive, a media type the renderer does not know; without an adapter the page throws.
  mediaAdapters: {
    'application/gzip': {
      encode: ({ body }) => body as BodyInit,
      generateExample: () => undefined,
    },
  },
  showResponseSchema: false,
  content: {
    renderResponseTabs: ({ tabs }) => <ResponseExamples tabs={tabs} />,
    renderOperationLayout: (slots) => (
      <CentredLayout
        main={
          <>
            {slots.header}
            {slots.description}
            {slots.apiPlayground}
            {slots.authSchemes}
            {slots.parameters}
            {slots.body}
            <ResponseBody />
            {slots.callbacks}
          </>
        }
        rail={slots.apiExample}
      />
    ),
    renderWebhookLayout: (slots) => (
      <CentredLayout
        main={
          <>
            {slots.header}
            {slots.description}
            {slots.authSchemes}
            {slots.parameters}
            {slots.body}
            <ResponseBody />
            {slots.callbacks}
          </>
        }
        rail={slots.requests}
      />
    ),
  },
});
