# Payments and automatic downloads: setup guide

What this does: a buyer picks ONE of the four editions, pays through Bayarcash (the engine behind BCL.my), and a personal download link is emailed automatically. The free Trial works the same way without payment.

IMPORTANT: this was written without being able to log in to Bayarcash, so it has not been tested end to end. Test everything in Bayarcash SANDBOX first (steps 8 and 9). A few Bayarcash details are marked "confirm" below.

## 1. Create the database tables
Supabase > SQL Editor > New query > paste all of `supabase/payments.sql` > Run.

## 2. Upload the planner files
Supabase > Storage > bucket `planners` (private, created by the SQL) > Upload these exact file names:
`DC_Signature_2027_Planner.pdf`, `Tutorial_Signature.pdf`, `DC_Minimalist_2027_Planner.pdf`, `Tutorial_Minimalist.pdf`, `DC_Coquette_2027_Planner.pdf`, `Tutorial_Coquette.pdf`, `DC_Luxury_2027_Planner.pdf`, `Tutorial_Luxury.pdf`, and the four trials: `DC_Trial_Signature_2027_Planner.pdf`, `DC_Trial_Minimalist_2027_Planner.pdf`, `DC_Trial_Coquette_2027_Planner.pdf`, `DC_Trial_Luxury_2027_Planner.pdf`.
If a name differs, edit the `file_path` column in the `product_files` table.

## 3. Brevo (free email sender, 300 emails/day)
1. Sign up at brevo.com.
2. Senders & IP > Senders > add `dearchapters.co@gmail.com` and click the verification link sent to that inbox.
3. SMTP & API > API keys > create a key and copy it.
Note: Gmail addresses sent through Brevo can land in spam. A custom domain fixes this later.

## 4. Bayarcash
In the Bayarcash console (via your BCL.my approval) collect:
- Portal key
- API token (personal access token)
- API secret key
- The API base URL for sandbox and for live (confirm in the Bayarcash docs; use the sandbox one first)

Set the callback URL (if the console asks) to:
`https://jnefsvstpljbrrdrffhb.supabase.co/functions/v1/bayarcash-callback`

## 5. Deploy the four functions
Supabase > Edge Functions > Deploy a new function (via editor). Create each with the same name as its folder and paste in its `index.ts`:
`create-checkout`, `bayarcash-callback`, `request-trial`, `download`.
For EACH one, turn "Verify JWT" OFF.

## 6. Set the secrets
Edge Functions > Secrets:

| Name | Value |
|---|---|
| BAYARCASH_PORTAL_KEY | portal key |
| BAYARCASH_API_TOKEN | API token |
| BAYARCASH_API_SECRET_KEY | API secret key |
| BAYARCASH_API_BASE | sandbox API base URL first (confirm) |
| BREVO_API_KEY | Brevo key |
| SENDER_EMAIL | dearchapters.co@gmail.com |
| SENDER_NAME | Dear Chapters |
| SITE_URL | https://dearchapters.github.io/dear-chapters-website |

Optional: `BAYARCASH_SUCCESS_STATUS` (default `3`, confirm), `FULL_PRICE` (default `59.90`).

## 7. Free trial test
Open the site with `?preview=1` on the end, e.g. `https://dearchapters.github.io/dear-chapters-website/?preview=1`, click "Get the free trial", use your own email. You should get the email within a minute.

## 8. Paid test (sandbox)
Same preview address, choose an edition, pay with Bayarcash sandbox test details. After payment you should land on the thank-you page and receive the email. Check Supabase > Table Editor > `orders` (status should be `paid`) and `payment_events` (verified = true).
If something fails, Edge Functions > the function > Logs shows the exact error. Send me that message and I will fix it.

## 9. If a paid order did not get an email
In `orders`, find the row with status `paid` and `emailed_at` empty, and send the buyer:
`https://jnefsvstpljbrrdrffhb.supabase.co/functions/v1/download?t=<download_token from the row>`

## 10. Go live
1. Switch Bayarcash and `BAYARCASH_API_BASE` (and keys) to live values.
2. Tell me, and I will set `CHECKOUT.live = true`, remove the "Coming soon" wording, and update the FAQ.

## Security notes
Secrets live only in Supabase. Prices are set on the server. Callbacks are verified with the HMAC checksum and amount. Download links are short-lived and limited to 10 uses. Never paste the secret keys into the website files.
