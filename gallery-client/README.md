# Christmas Social gallery browser client

The guest sharing interface and admin queue share the same browser compression library. The uploading device produces metadata-free JPEG/WebP variants: thumbnail up to 400 px / 50,000 bytes, display up to 1,600 px / 500,000 bytes. Orientation is applied before encoding. Source files stay on the device. HEIC conversion is lazy-loaded only when native decoding cannot open the image; it still runs locally.

From the repository root, install dependencies in `gallery-client/`, `firebase/`, `firebase/functions/`, `firebase/admin-dashboard/` and `cloudflare/gallery-worker/` with their lockfiles. Use Node 24 and Java 21+ on PATH. Then run `npm run gallery:local`.

| Local service | Address |
| --- | --- |
| Guest sharing and gallery | http://127.0.0.1:5174/ |
| Church management | http://127.0.0.1:5173/ |
| Firebase API | http://127.0.0.1:5999/v1 |
| Local image Worker | http://127.0.0.1:8787 |

Local management login: `localadmin` / `local-gallery-only`. These credentials are generated/configured only for the demo emulator. The launcher creates random local signing keys and uses no production database or Cloudflare storage. Stop it with Ctrl+C. Local R2 files persist under `.gallery-local/`; the default Firestore emulator data is temporary, so restart does not promise to restore prior gallery metadata. For a clean rerun, remove only disposable local R2 data after stopping the launcher.

The guest flow is Take/choose → preview → Share photos. Automatic publication is the default. Prior approval, guest/admin upload switches and bulk hide/show live under Photo gallery in management. An individual failed upload does not block successful photos.

Guest upload authorization restores or renews its session for share, retry and resume, including after reload. Already authorized uploads reconcile their saved IDs first. Management refreshes failed thumbnail links at most once per photo per minute. Session unit regressions run with `npm --prefix gallery-client test` (also included in root `npm test`); browser regressions cover reload/retry and expired thumbnails.

When a new guest session is needed, Share and Retry wait for a completed Turnstile check. The page opens one shared session before changing photo states, consumes each verification token once, and preserves prepared photos if verification is rejected. Expired checks refresh automatically; script failures, challenge errors and timeouts show a Retry verification control. Valid saved sessions and already authorized photo transfers continue without another check. Verification remains enforced by the production API.

Managed Turnstile can ask a guest to tick a checkbox. The page pauses its automatic-check watchdog while Cloudflare is awaiting that interaction and keeps selected photos ready. Smaller upload cards use the compact widget because Cloudflare's flexible size has a 300 px minimum. Challenge failures show a reference code; for example, `110200` means the hostname is not allowed, while `600010` is a challenge rejection and can occur in automated browsers. An automated-browser rejection alone does not establish the cause of a guest's failure.

Run `npm run gallery:test:verification` from the repository root for isolated mobile browser regressions. This uses the existing Playwright installation in `firebase/admin-dashboard/`, an owned gallery-only server on port 5187, real device-side image compression and mocked verification/API/storage responses. It does not require an emulator or access production services. It checks waiting, expiry, rejection, loading failures, saved sessions and restored photo retries. It does not replace an Android Chrome or iPhone Safari test against the deployed Turnstile widget.

To release a guest verification fix, commit/push the source and let `.github/workflows/public-site.yml` rebuild `gallery-client` and publish the public GitHub Pages site. GitHub Pages must use **GitHub Actions** as its publishing source. The ignored generated `assets/gallery/` files are included by that build. Rebuilding or deploying only Firebase Hosting updates the separate admin dashboard and does not publish the public guest uploader. A browser-only verification fix does not require a Firebase function or Cloudflare Worker deployment.

If Cloudflare shows success but Share is rejected with `VERIFICATION_REQUIRED`, check the **deployed** Firebase configuration: its public site key, expected hostname/action and `GALLERY_TURNSTILE_SECRET` must belong to the same widget. A correct public key does not prove the private secret matches. Updating that Firebase secret requires an API redeployment; pushing the public site cannot repair a mismatched production secret. Compare or transfer secret values without displaying them or storing them in the repository. See the production runbook for secret configuration and the API deployment command.

The public site now uses `https://wpvlhc-christmas-social-2026.ivory-gy.com`; the backend also supports the legacy `https://wpvlhc-gala-2026.ivory-gy.com` origin. Keep both origins in Firebase and Worker CORS, both hostnames in the existing Turnstile widget, and both hostnames in Firebase `GALLERY_TURNSTILE_HOSTNAMES`. The Firebase API URL stays unchanged. Serving or redirecting the old website is separate from backend compatibility. See the [domain-change checklist](../api-spec/PROD_DEPLOYMENT_README.md#changing-the-public-domain-while-keeping-old-links).

The admin queue compresses one source at a time, transfers at most two photos concurrently, and bounds persisted compressed data to 25 MB. It retains completed IDs across reloads. A browser may require source-file reselection to resume; the page must remain open while sharing. Hidden photos are retained for management, and changing approval mode does not expose them. Management can also permanently delete single/selected photos after typing `delete`; durable file cleanup removes staging/retained/published copies and releases capacity only after confirmation from storage. Old upload requests cannot restore deleted IDs. Existing viewing links/caches may last up to five minutes. See the [admin deletion guide](../firebase/admin-dashboard/README.md#delete-gallery-photos).

`npm run gallery:build` builds browser assets, management and a Worker deployment dry run. The Jekyll upload page is `/gallery/upload/`; build the gallery client before `bundle exec jekyll build` so `/assets/gallery/` exists. The generated assets are ignored by Git and must be included by the public host's build/publishing process. Do not assume a plain Jekyll-only host will run npm automatically. The existing invitation JavaScript integration remains separate.

`npm run gallery:test:e2e` runs a local Chrome test using the same services; installed Chrome is used by default, or set `PLAYWRIGHT_CHANNEL`. Unit and Firestore integration checks are under `firebase/functions/`, with isolated demo namespaces. Worker runtime checks are under `cloudflare/gallery-worker/`.

Before launch, perform real-device camera/library tests on iPhone Safari and Android Chrome, including rotated and HEIC photos and interruption recovery. The local automated browser check does not prove those device-specific cases or a 2,000-photo real-world batch. Use a representative large collection to measure duration and memory on the intended admin device.

Start production work with the [complete deployment runbook](../api-spec/PROD_DEPLOYMENT_README.md). Cloudflare-specific details remain in [the Worker guide](../cloudflare/gallery-worker/README.md). Firebase and frontend hosting still need their own releases; deploying only the Worker is not a complete gallery deployment.
