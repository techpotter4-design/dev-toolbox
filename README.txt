DevToolbox Chat — Instagram-style reaction patch

Files:
- chats-reaction-js.patch.txt: exact replacement for the reaction-rendering section in chats.js
- chats-reaction-css.patch.txt: CSS to append to chats.css

What this changes:
- Removes the pill, border, count and background around reactions.
- Keeps the emoji separate from message text.
- Anchors the emoji to the bubble's lower-left edge so it floats over the bubble border.
- Leaves the existing Supabase reaction table and reactTo() logic untouched.
- Reserves a little vertical room so the reaction does not collide with the next message.

Important:
I attempted to update the GitHub files directly, but GitHub returned HTTP 403
(Resource not accessible by integration). No repository files were changed.
Apply these two small patches manually to the existing chats.js and chats.css.
Do not replace chats.html or touch community/dashboard files.
