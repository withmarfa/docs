| Code | Meaning |
| --- | --- |
| 0 | Done. |
| 1 | The server refused the request (a wrong or spent setup code included), the CLI refused it before sending, the answer came from another contract, a docs page does not exist, the archive of an export or a restore lacks blobs it names, an import left records unsaved (refused, changed after the preview, failed or not tried), or a new plugin's first run failed; a retry does not change it. |
| 2 | The command line or the profile file was wrong, or named no store or server. |
| 3 | The environment failed (unreachable, timed out, a 5xx, a 408, a 425, a 429, an answer naming no contract, full local storage, a working copy another program was writing to, a folder `folders forget` could not read or change, a docs site that cannot be read, a check for a new release that failed or was already running, a new build installed under `folders watch --exit-on-new-build`, a sign-in code that is no longer valid); try again. |
| 4 | The working copy or the queue refused under the device rules, a folder's server answers as another Marfa instance, the keychain cannot be used (locked, missing, unreadable, or none on this system), or the core stopped on a fault of its own. |
| 5 | There is no credential, a profile's key command gave none, the credential was refused, or the sign-in ended; run `marfa login` to start one. |
| 6 | `plugins install` installed the plugin, and its connector needs a step that this command can't take before it runs; the answer lists each one with its command, and the same command goes on from there. |
| 130 | You ended a long-lived command (`folders watch`, `events`, `device changes`, `cloud link`) with Ctrl-C, or ended one that was still stopping with a second Ctrl-C. |

`marfa device drain` prints its complete report on stdout and sets the exit code from it: 0 when the pass completed (refused writes included), 3 when writes went undelivered or the pass could not run, and 5 when a credential stopped the pass. These exits print no additional refusal on stderr. The report counts refused verdicts separately, in plain text.

When `marfa device catch-up` fails, the refusal says whether the catch-up had already changed the catalog the copy holds; the copy keeps that change. With --json, the refusal carries this as "catalog_changed" beside "exit".

When the server refuses a command, the refusal ends with the server's `X-Request-ID` on a line of its own, `Request ID: <id>`; quote it when you report the problem. With --json the refusal carries it as "server.request_id". A failure the command line met without a server's answer shows none.

With --json a refusal is the last line of stderr, one JSON object, after any plain lines such as a warning or the write line:

```text
{"error":{"code":...,"message":...,"server":{"status":...,"code":...,"details":...,"request_id":...}|null,"local":{"code":...,"details":...}|null,"retry_after_seconds":...},"exit":N}
```

where error.code is one of: `not_found`, `unauthorized`, `forbidden`, `validation`, `unknown_type`, `rate_limited`, `server`, `io`, `network`, `unnamed_answer`, `decoding`, `store`, `store_busy`, `storage_full`, `signed_out`, `no_keychain`, `redirect`, `no_server`, `no_cursor`, `hydration_incomplete`, `no_catalog`, `reading_handle`, `wrong_schema`, `store_damaged`, `unsent_differs`, `copy_expired`, `stream_incomplete`, `wrong_server`, `bytes_absent`, `no_room`, `contract_mismatch`, `server_too_old`, `canceled`, `first_sync_waiting`, `sync_paused`, `renewal_refused`, `invalid`, `not_answerable`, `fault`, `watch`, `instance_changed`, `server_restored`, `usage`, `install`, `no_store`, `no_credential`, `key_command`, `device_code_ended`, `sign_in_ended`, `preview_ended`, `file_name_mismatch`, `cloud_link_failed`, `blobs_missing`, `docs_page_not_found`, `docs_section_not_found`, `docs_unreachable`, `connector_host`, `apple_bridge`, `first_run_failed`, `plugins_unreachable`, `plugins_unproven`, `release_check_failed`, `conflict`, `too_large`.
