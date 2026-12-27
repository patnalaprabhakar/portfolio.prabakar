# Admin Firebase sign-in

The portfolio editor lives at `/admin`. Firebase Authentication handles
Google and email/password sign-in. The server verifies Firebase ID tokens and
only allows the verified account matching `ADMIN_EMAIL`. Successful sign-ins
create an eight-hour signed `HttpOnly` session cookie. Public registration is
disabled; user credentials stay in Firebase, while the admin profile and
portfolio data are stored in Turso.

## Configure Turso

Create a database in Turso and set these environment variables locally and in
Netlify:

- `TURSO_DATABASE_URL`: the database URL, for example
  `libsql://your-database-your-org.turso.io`.
- `TURSO_AUTH_TOKEN`: an auth token with read/write access to the database.

Use the remote `libsql://` database URL in Netlify. A `file:` URL is local
development storage and is not a persistent database for a Netlify deployment.

The app creates its key-value table automatically on first use. Netlify
functions use the libSQL web client so they do not depend on a platform-specific
native driver. Keep the token private and do not commit it.

Profile photos, project images and videos, and CV PDFs uploaded from `/admin`
are stored as binary assets in Turso and served through this application's
Netlify functions. Uploads accept JPG, PNG, WebP, MP4, WebM, MP3, and PDF files up
to 200 MB. Social and project destination URLs remain links because they point
to external profiles and demos. Any media URL saved before this upload feature
must be replaced by uploading that file again in `/admin` to store its bytes in
Turso.

To copy existing Netlify Blobs data, link this project to its Netlify site with
`npx netlify link`, set `NETLIFY_AUTH_TOKEN` locally, then run a dry run:

```sh
npm run migrate:blobs
```

The script copies the `portfolio-content`, `portfolio-messages`, and
`admin-auth` stores. It never deletes source data and preserves existing Turso
rows by default. Apply the copy with:

```sh
npm run migrate:blobs -- --apply
```

Add `--overwrite` only if you intentionally want Netlify values to replace
existing Turso rows. The migration does not delete Netlify data. Deploy the
Turso-backed code after verifying the copied records, and keep the original
Blobs data until the new deployment is confirmed.

## Configure Firebase Authentication

1. In [Firebase Console](https://console.firebase.google.com/), create or
   select a project and add a **Web app**.
2. Open **Authentication → Sign-in method** and enable **Google** and
   **Email/Password**. Under **Settings → Authorized domains**, add
   `portfolio-prabakar.netlify.app` for the current production Netlify site.
   Keep `prabhakar-portfolio-main.netlify.app` authorized while the previous
   site is still in use. Add `localhost` only for local development. Firebase owns this allowlist;
   Netlify environment variables cannot authorize a Firebase sign-in domain.
3. Set `ADMIN_EMAIL` to the intended Google account. First Google sign-in
   creates its Firebase account automatically, but the server grants portfolio
   access only to that configured email. Create and verify an email/password
   account in Firebase Authentication if manual sign-in is also needed.
4. Copy the Firebase web app's `apiKey`, `authDomain`, `projectId`, and `appId`
   into the matching `VITE_FIREBASE_*` values in the ignored local `.env` and
   Netlify site environment settings. Set `FIREBASE_PROJECT_ID` to the same
   Firebase project ID, and set `ADMIN_EMAIL` and `ADMIN_SESSION_SECRET`.
   Generate or update the session secret with `npm run admin:secrets`; the
   command writes it directly to `.env` without displaying the secret.
5. Configure Turso as described above. Restart Netlify Dev after updating the
   local `.env`, then open `/admin` and sign in with Google or the admin
   email/password account.
6. The app name shown on Google's consent screen is configured separately in
   Google Cloud Console under **Google Auth Platform → Branding**. Set its app
   name to the portfolio name for the same Firebase project.

Firebase email/password and Google providers must refer to the same Firebase
admin account if both methods are to work for the same email. Firebase stores
authentication credentials and password reset tokens; the app never stores
plain-text passwords in Turso. No Firebase service-account private key is
required by the server for ID-token verification. If Google sign-in reports an
existing email/password account, sign in with its password to link Google. If
Google was set up first, expand **Set up both sign-in methods** on `/admin` and
choose **Add email/password to a Google account**. The same section provides
the reverse linking flow. Password recovery opens its own form and requires
the Firebase account email; it uses Firebase's reset flow, not a separate OTP
recovery address.

## Local development

Link the project to its Netlify site with `npx netlify link`, then run:

```sh
npm run dev
```

Netlify Dev serves the app and its functions at `http://localhost:8888`.
Configure Firebase and Turso values in the ignored `.env` file. Run with
`npm run dev`, not Vite preview, because Vite does not provide Netlify
Functions. Linking the Netlify site is needed only to read the existing Blobs
stores during migration.

## Admin account and recovery

The Firebase account must match `ADMIN_EMAIL` (case-insensitive) and have a
verified email. Use **Forgot password?** on the admin page to request a reset
from Firebase. To change the allowed admin, update `ADMIN_EMAIL` in Netlify
and provision that account in Firebase Authentication.
