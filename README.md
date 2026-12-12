# DTasks

A simple daily to-do app for your iPhone. It lives on your Home Screen like a normal app and works without internet. Your tasks stay on your phone and are never sent anywhere.

You do not need to know how to program. Follow the steps below once to get it onto your phone.

## Put it on your iPhone

1. **Create a GitHub repository.** Sign in at github.com, click **New repository**, give it a name (for example `DTasks`), choose **Public**, and click **Create repository**.
2. **Upload the files.** On the new repository's page click **uploading an existing file**, then drag in everything from this folder (the `js` and `icons` folders too, along with `index.html`, `sw.js` and the rest). Click **Commit changes**. The `tests`, `docs` and `tools` folders are not needed, but they do no harm if you upload them.
3. **Turn on GitHub Pages.** In the repository go to **Settings → Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**, pick the branch **`main`** and the folder **`/ (root)`**, then click **Save**. After a minute or two the page shows your address, which looks like `https://<your-username>.github.io/<repo-name>/`.
4. **Open the link in Safari on your iPhone.** It has to be **Safari**, not Chrome or another browser, or the install option will not appear.
5. **Add it to your Home Screen.** Tap the **Share** button, scroll down and tap **Add to Home Screen**, then tap **Add**.
6. **Open it once from the new icon while you are online.** This lets the app save itself on your phone.
7. **Done.** From now on it works offline, even in airplane mode.

Note: tasks you enter in Safari before Add to Home Screen do not carry over to the Home Screen app, because the two keep separate data. Set everything up from the icon.

## Backups

Your tasks are stored only on your iPhone, so back them up.

- Use **Back up now** (Settings tab) about once a week. The app shows a reminder banner when a week has passed.
- When your iPhone asks where to save the file, choose **Files** or **iCloud Drive**, so the backup is not stored only on the phone.
- To get your tasks back, use **Restore from backup** and pick the saved file.

**Warning: deleting the app's icon from the Home Screen deletes all of its data.** Make a backup first if you ever plan to remove or reinstall it.

## Updating the app

When you change any app file, tell the phone there is a new version:

1. Open `sw.js` and change `const VERSION = 'v1';` to the next number, for example `'v2'`.
2. Upload (push) the changed files to GitHub the same way as before.
3. On your iPhone, swipe the app away in the app switcher and open it again. Do that twice: the first time downloads the update in the background, and the second time shows it.

If you add a new file that the app needs, also add it to the `FILES` list in `sw.js`. (`npm test` checks this for you.)

## For developers

- `npm test` runs the unit tests (Node 20 or later, nothing to install).
- `node tools/serve.mjs 8080` serves the app at http://localhost:8080/.
- `node tools/make-icons.mjs` regenerates the icons in `icons/`.

## For developers: running the tests

- Unit tests: `npm test`
- End-to-end and screen-size tests: run `node tools/serve.mjs 8080`, then open
  `http://localhost:8080/tests/e2e/?run` in a browser. It drives the real app in frames from
  320px phones to 1440px desktops, using throwaway databases, so your own tasks are untouched.
