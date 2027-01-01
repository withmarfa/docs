Marfa stores typed records, called items, and the edges between them. This reference describes its HTTP API.

### Authentication

Send a credential in the `Authorization` header as `Bearer <token>`: an API key (`marfa_k1_…`) or the access token of an app someone signed in to (`marfa_at_…`). In this reference, *you* means the credential that sends the request.

### Recent sign-in

Restoring an archive or a backup, moving the sign-in address, changing `allow_private_addresses`, changing where files and backups go (`backup_path` and the `object_store_` settings other than `object_store_secret_access_key`), making a connector host or a fresh link for one, and installing a newer version of a plugin that changes its connector's `sign_in`, or `code` beyond `url`, also need the owner to have signed in within the last fifteen minutes. An app's access token whose owner signed in longer ago is answered `401 insufficient_user_authentication` with `WWW-Authenticate: Bearer error="insufficient_user_authentication", max_age="900"`, as RFC 9470 describes. Send the owner through `GET /oauth/authorize` with `max_age=900`: Marfa asks them to sign in again, and the tokens the code leads to carry the new sign-in. A refreshed token keeps the time of the sign-in it came from. An API key has no sign-in to renew, so it is refused these acts with `403 app_sign_in_required`, and the private local command makes them without one.

### Local command

An operation marked `x-marfa-local-command` also answers the private local listener: a Unix socket that only the account running the instance can open. The connection is the proof, so the request carries no credential, and no security scheme here describes it. The `marfa` command line reaches it with `--socket`.

### Permissions

Your credential reads and writes only the types its permissions reach. If you ask by ID for an item you can't read, Marfa answers as if the item doesn't exist. An edge appears in a response only if you can read both its edge type and the item it starts from.

### Pagination

A list returns one page at a time, as `{ "data": [...], "next_cursor": "..." }`. To get the next page, send `next_cursor` back as `cursor`. The last page has `next_cursor: null`. A page ends early once it holds 4 MiB, and can be short or empty for other reasons, and still have more after it, so stop only when `next_cursor` is `null`. A list that can't page answers `{ "data": [...] }` alone.

### Answers

An operation that returns one object returns it bare, and wraps it only where the answer holds more than the object. A delete answers `200` with `{ "ok": true }` once the thing is gone, and `200` with the object where the object stays in a new state. No operation answers `204`. Marfa reads and sends an answer larger than 4 MiB in parts, so a later part can show a change made after an earlier one. If it can't finish one, it closes the connection before the end, so send the request again.

Read an answer as it arrives. The answers to your reads that you have yet to read can come to 64 MiB together, and those to your writes to another 64 MiB, not counting answers of 64 KiB or less, exports, event streams and the bytes of a blob. A request past that waits until you read some, and returns `429 rate_limited` and does nothing if it waits longer than 20 seconds.

### Query parameters

Every operation refuses a query parameter it doesn't recognize with `400 validation_error`, so a misspelled filter can't silently return everything. A boolean parameter is `true` or `false`, and anything else, `1` and `yes` included, is a `400 validation_error`. The `edge[<type>]` and `backref[<type>]` filters on `GET /items` and `GET /items/stats` are recognized for any type. Marfa ignores any parameter that starts with `_`, so use that prefix for a parameter of your own, such as a cache buster. The OAuth operations `GET /oauth/authorize`, `POST /oauth/token`, `POST /oauth/revoke` and `POST /oauth/device-authorization` ignore a parameter they don't recognize, as RFC 6749 requires.

### Errors

An error answers `{ "error": { "code": "...", "message": "...", "details": {} } }`. Use `code` in your logic: each operation lists the codes it can return, and the `X-Error-Code` header repeats it. `message` is for people and can change. A refusal for faulty values lists each in `details.errors`, an array of entries with a `path` and a `message`. A `path` is a JSON pointer (RFC 6901) to the fault in the JSON Marfa judged, such as `/properties/title` or `/tags/1` in the request body; a fault in a query parameter, a header or a path parameter is its bare name, such as `limit`. Where a refusal also has `details.field`, it names the field the refusal is about. A version conflict also carries the item or edge as it stands now, in `current`, so you can merge and try again.

The OAuth operations under `/oauth/` answer their own errors in the shape their RFCs define, `{ "error": "...", "error_description": "..." }`, with no `X-Error-Code`. A refusal every operation shares, such as `412` or `429`, keeps the shape above.

When the instance, or your address, has as many connections open as the instance allows, Marfa ends a new one before it reads a request. It returns `503 too_many_connections` with a `Retry-After` header, or closes the connection with no answer. This can happen on any operation, so none lists it. Nothing changed, so try the request again.

### Idempotency

A write that takes an `Idempotency-Key` header is safe to retry. Send the same request with the same key, and Marfa returns the first response, with `Idempotency-Replayed: true`, and doesn't write again. A key belongs to the credential that sends it. While the first request with a key is still running, a repeat returns `409 idempotency_key_in_flight` and writes nothing, so retry it. Reusing a key for a different request returns `422 idempotency_key_reused`. Repeating a request after Marfa moves to another contract version returns `422 idempotency_contract_changed`, with the first response's status in `details.original_status`, and doesn't write again.

### Request bodies

A body is JSON, sent with `Content-Type: application/json`. A request that doesn't send its body as JSON returns `400 validation_error` and changes nothing, even if it has no body at all. The exceptions are `POST /blobs`, which takes the bytes of a blob, and `POST /restore`, which takes an archive. `POST /oauth/token`, `POST /oauth/revoke` and `POST /oauth/device-authorization` take a form (`application/x-www-form-urlencoded`), as their RFCs define. `POST /oauth/register` takes JSON, and answers a request that isn't JSON with `400 invalid_client_metadata`.

The bodies of the requests you have in progress can come to 64 MiB together, not counting uploads and bodies of 64 KiB or less. A request past that waits for the earlier ones, and returns `429 rate_limited` and does nothing if it waits longer than 20 seconds. A body larger than its operation takes returns `413 request_too_large`, with the limit in `details.limit_bytes` and, where a setting sets it, that setting's name in `details.setting`. A body that holds more than 4,194,304 JSON values returns `413 request_too_large`.

The properties of an item, or of an edge, can come to `max_bulk_request_bytes`, 16 MiB unless the instance sets another. A write that would take them further returns `413 request_too_large`, with the limit in `details.limit_bytes`. An item or edge that already holds more takes a write that adds nothing.

### Time

Every time is UTC, written as `2026-10-03T09:30:00.000Z`. A time field is named for what happened, such as `created_at`. A filter on a time field pairs `_after` and `_before`, and both leave out the time you give, except `updated_after`, which includes it so that nothing changed at the same moment is skipped. `GET /occurrences` takes a window, `from` and `to`, instead.

A filter expression can also name a date relative to today: `today`, `this_week`, `this_month` or `this_year`, without quotes, with a whole number joined to it where you need one, as in `updated_at gt today-7` or `occurred_at eq this_month-1`. It stands for that whole day, week, month or year, where a date in quotes is its midnight in UTC. Today is the date when you send the request in the time zone that `time_zone` names, or in UTC. The pages after the first keep the first page's date. In a URL, write `+` as `%2B`.

### Event stream

`GET /events` sends each change as a frame whose `id:` is its event ID, in the order Marfa made the changes. To resume, reconnect with the last ID you received as `Last-Event-ID`, under any `type` or `edges` filter: Marfa replays what you missed, then sends `stream_live`. Send that frame's `event_fingerprint` as `X-Marfa-Cursor-Fingerprint` too: if Marfa's data directory was restored from an earlier copy since, it answers `409 log_went_back` rather than replay from an ID it has given to another event. Marfa reads your credential again before each batch of frames and every 30 seconds: you receive only what it can read now, and a credential that's revoked or expired ends the stream, so reconnect with a current one. The events of more than 64 KiB that your streams have yet to read can come to 64 MiB together, and the next one waits until you read some, so read each stream as it arrives. Ignore lines that start with `:`.

### Web pages

A web page can connect from a browser with no setup. `POST /oauth/register` and the discovery documents answer any origin, so the page registers itself, then opens the authorization endpoint in a window for the owner to approve. Once the owner approves it, the origin of each redirect URI it registered may call every operation from a browser. Send the access token in `Authorization`: no response allows a browser's credentials.

### Every response

Every response to a request Marfa reads carries `X-Marfa-Contract`, the version of this contract, which is also this document's version. It also carries `X-Request-ID`, which identifies the request if you report a problem. Send `X-Marfa-Contract` on every request but a read of `/` and of `/health`, naming the contract version your client was built for. A request that names another version, or a value that is not a whole number, returns `412 contract_mismatch` and changes nothing. A request that names none is served.
