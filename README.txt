DevToolbox microphone recording fix

1. Open the repository file chats.js.
2. Find the existing startRecording() and stopRecording() functions.
3. Replace both complete functions with the code in chats-audio-recording-fix.patch.txt.
4. Save/commit chats.js.
5. Test from an HTTPS page on Android: tap mic, allow permission, record 5–10 seconds, tap mic again, wait for upload, then play the sent audio from the other account/dashboard.

No dashboard HTML, Supabase SQL, wallet, group or Community navigation files need changing.

The current Supabase bucket, tables, audio MIME allowlist and access policies are already present.
GitHub direct update was blocked with HTTP 403, so no repository file has been changed by this operation.
