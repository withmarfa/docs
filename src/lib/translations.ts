import { translations as base } from '@withmarfa/docs-kit';

// A key is the label's English text followed by its context in parentheses, as in `.translations/keys.json.js` in each package (fumadocs-openapi 12.6.11); a value replaces the whole label. The OpenAPI anchors, such as `response-body`, are fixed in the package and do not follow it.
export const translations: Record<string, string> = {
  ...base,

  'Cookie Parameters(operation page)': 'Cookie parameters',
  'Example Request(operation page)': 'Example request',
  'Example Requests(operation page)': 'Example requests',
  'Example Response(operation page)': 'Example response',
  'Header Parameters(operation page)': 'Header parameters',
  'Path Parameters(operation page)': 'Path parameters',
  'Query Parameters(operation page)': 'Query parameters',
  'Request Body(operation page)': 'Request body',
  'Response Body(operation page)': 'Response body',

  'Add Item(playground)': 'Add item',
  'Enter Property Name(playground)': 'Enter property name',
  'Enter Value(playground server select)': 'Enter value',
  'Property Name(playground)': 'Property name',
  'Remove Item(playground)(aria-label)': 'Remove item',
  'Request Failed(playground result display)': 'Request failed',
  'Show Property(playground)': 'Show property',
  'Switch Field(playground)': 'Switch field',
  'Try in Playground(playground)': 'Try in playground',

  'Copied Link(schema UI)(aria-label)': 'Copied link',
  'Copy Link(schema UI)(aria-label)': 'Copy link',
  'Filter Properties(schema UI)': 'Filter properties',
  'Multiple Of(schema UI)': 'Multiple of',
  'Show Path(schema UI)(aria-label)': 'Show path',

  'Bad Gateway(playground status info)': 'Bad gateway',
  'Bad Request(playground status info)': 'Bad request',
  'Internal Server Error(playground status info)': 'Internal server error',
  'Method Not Allowed(playground status info)': 'Method not allowed',
  'Moved Permanently(playground status info)': 'Moved permanently',
  'No Content(playground status info)': 'No content',
  'Not Found(playground status info)': 'Not found',
  'Not Modified(playground status info)': 'Not modified',
  'Service Unavailable(playground status info)': 'Service unavailable',
  'Too Many Requests(playground status info)': 'Too many requests',
  'Unprocessable Content(playground status info)': 'Unprocessable content',

  'Client Credentials(OAuth dialog)': 'Client credentials',
  'Device Authorization(OAuth dialog)': 'Device authorization',
  'Resource Owner Password Flow(OAuth dialog)': 'Resource owner password flow',

  'Image Thumbnails(image zoom)(aria-label)': 'Image thumbnails',
  'Zoom In(image zoom)(aria-label)': 'Zoom in',
  'Zoom Out(image zoom)(aria-label)': 'Zoom out',
};
