# Connect the People stats to your Google Sheet

This takes about 5 minutes and uses your existing Google account. The names and
activity go into a Sheet that only you can open.

1. **Make the Sheet.** Go to [sheets.new](https://sheets.new) and name it something like "Quiétude stats".
2. **Open Apps Script.** In the Sheet's menu, choose **Extensions > Apps Script**.
3. **Paste the script.** Delete everything in the editor, then paste the whole of
   [`google-apps-script.gs`](google-apps-script.gs).
4. **Set your password.** Near the top, change `'change-me'` to a password only you know, e.g.
   `const PASSWORD = 'my-quiet-secret';`. Click the **Save** icon.
5. **Deploy it.** Click **Deploy > New deployment**. Click the gear next to "Select type" and pick **Web app**. Set:
   - **Execute as:** Me
   - **Who has access:** Anyone

   Click **Deploy**.
6. **Allow access.** Google asks you to authorize. Pick your account. If you see
   "Google hasn't verified this app", click **Advanced**, then **Go to … (unsafe)**. That
   warning appears because you wrote the script yourself. Then click **Allow**.
7. **Copy the Web app URL.** It looks like `https://script.google.com/macros/s/…/exec`.
   Send it to Claude, or paste it into `people.js` as `const SHEET_URL = '…';`.

Once the URL is in place, visitors get the name question and their activity starts
showing up. Open `stats-people.html` on your site and enter your password to see it.
The Sheet gets two tabs, **People** and **Activity**, which you can also read directly.

## Good to know

- **Who can see what.** The data is readable only with your password, or in your Google account.
  Anyone can *send* made-up visits to the script, because the app has to, so a prank entry is possible.
- **Changing the script later.** Use **Deploy > Manage deployments**, edit the existing
  deployment, and pick **New version**. Doing it that way keeps the same URL.
- **Changing the password.** Edit the `PASSWORD` line and redeploy as above, then use
  **Forget password** on the stats page and sign in again.
- **Removing someone.** Delete their row in the People tab (and their Activity rows if you like).
