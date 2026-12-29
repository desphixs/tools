# GIF maker local draft recovery investigation

Draft recovery is not implemented. The editor currently holds source files and edits in memory, so leaving the page can discard them. The browser's unload warning and the editor's back-link warning reduce accidental loss; browser support for intercepting same-document back and forward navigation varies, so warnings are not a recovery mechanism.

## Candidate design

Use an opt-in local draft stored in IndexedDB, with the source `Blob`s and a versioned record for source order, frame durations, clip range, crop, output settings, and the selected frame. Recreate object URLs and image or video resources on restore; never persist object URLs. Keep generated GIFs separate from editable source data and avoid silently restoring a generated result as current. Store nothing on a server and provide an explicit delete-draft action. Explain on the device that anyone with access to the browser profile may be able to access its local draft.

Browser storage quotas vary by browser, device and available disk space. Query `navigator.storage.estimate()` where available, impose an application-level byte cap before accepting a save, and handle quota errors without disrupting the active in-memory edit. A cap needs device and browser evaluation; the current 100 MB video and 120 MB image limits are not a promise that the browser can save that much. Browser eviction, private browsing, cleared site data, and denied persistence can still remove drafts. A request for persistent storage is a possible enhancement, not a guarantee.

## Save, restore and cleanup

Save an atomic versioned snapshot after edits settle, with progress and a visible saved or failed state. Avoid repeated writes of unchanged media. On reopening, offer restore or discard before replacing an active edit, validate schema, file count, dimensions and settings, and handle missing or corrupt blobs without destroying an existing session. Define a clear retention period and delete expired records, replaced blobs, and drafts explicitly discarded by the user. Release reconstructed object URLs when the edit closes. Keep draft persistence out of export and provide a usable editor if storage is unavailable.

Before implementing, decide the storage cap, retention period and opt-in wording. Then verify quota exhaustion, eviction, partial writes, schema migration, privacy behavior, deletion, reload and restore across supported browsers and mobile devices. Do not promise recovery until those checks are complete.
