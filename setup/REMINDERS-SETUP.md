# Turn on the noon push reminders

The daily reminder is sent as a push notification by a scheduled GitHub job
(`.github/workflows/noon-reminder.yml`) every day at 12 noon in each person's own
time zone. It needs two secret values, which Claude gave you in the project thread.
Never put them in a file in this repository.

1. **Add the GitHub secrets.** In the repository, open **Settings > Secrets and variables > Actions**
   and click **New repository secret** twice:
   - Name `VAPID_PRIVATE_KEY`, with the private key as the value.
   - Name `PUSH_KEY`, with the push key as the value.
2. **Update the Apps Script.** Open your stats Sheet, then **Extensions > Apps Script**. Replace
   everything with the new [`google-apps-script.gs`](google-apps-script.gs). Put back your own
   `PASSWORD`, and set `PUSH_KEY` to the same push key as in step 1. Click **Save**.
3. **Redeploy, keeping the same URL.** Click **Deploy > Manage deployments**, then the pencil icon.
   Under **Version** pick **New version**, then click **Deploy**.
4. **Check it.** In the repository, open **Actions > Noon reminder > Run workflow**, tick
   "Send to everyone right now", and run it. Everyone signed up gets today's quote within a minute.
   The run's log shows how many were sent.

## Good to know

- People sign up for push automatically when reminders are on and they next open the app. A new
  **Push** tab appears in the Sheet with one row per browser.
- **iPhone and iPad** get push only when Quiétude is added to the Home Screen (iOS 16.4 or later).
- GitHub sometimes starts scheduled jobs a few minutes late, so a reminder can arrive around 12:05–12:25.
- GitHub pauses scheduled jobs in a repository with no commits for 60 days. If that happens,
  GitHub emails you; turn it back on under **Actions**.
