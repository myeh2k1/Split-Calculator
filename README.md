# Split Calculator · GitHub Pages PWA

Offline-capable mobile-first React + TypeScript receipt splitting app in sage green and cream. No backend, login, database, server, external API or tracking. Your personal receipts, drafts, friends and groups remain in local browser storage. The production build is included in **docs/**.

## Publish to GitHub Pages (no build required)

1. Extract the ZIP. The **SplitCalculator-GitHubPages** folder is the repository root; upload its contents, not the enclosing folder.
2. Create a new GitHub repository, for example `split-calculator`. GitHub Pages supports public repositories on the free plan. The deployed app code is public, but local user data is never uploaded by the app.
3. Upload or push all project contents including the full `docs/` folder, preserving its directory structure. Keep `docs/.nojekyll` when using Git. Never commit your personal backup JSON.
4. In GitHub, open the repository's **Settings > Pages**. Under Build and deployment, choose **Deploy from a branch**. Select **main** and **/docs**, then Save.
5. Open the URL shown in Pages settings once deployment completes. A repository named `split-calculator` usually provides `https://YOUR-USERNAME.github.io/split-calculator/`. Relative resource paths and service worker scope support any repo name.

Optional terminal upload: create an empty GitHub repository first, then run from the extracted project folder:

```bash
git init
git add .
git commit -m "Deploy Split Calculator PWA"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/split-calculator.git
git push -u origin main
```

Use your GitHub username/repository and authenticate normally. Then enable Pages as above.

Published folder structure:
```
repository/
  docs/
    index.html
    sw.js
    manifest.webmanifest
    .nojekyll
    icon-192.png
    icon-512.png
    assets/
  src/
  public/
  scripts/
  package.json
  package-lock.json
  tsconfig.json
  README.md
```

Official guide: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## iPhone installation
Open the published HTTPS URL in Safari > Share > Add to Home Screen. Enable Open as Web App if offered. The first complete online load installs the offline cache. No weekly signing or App Store installation is needed. Export backups regularly because browser-managed storage may be cleared.

## Automatic receipt history
As soon as you add receipt details, items or participants, the app creates a history entry and autosaves every edit to the same ID. Unbalanced drafts appear in History, and balanced receipts can be shared. New receipt preserves the current entry and starts a fresh one. Tap an existing history entry to resume editing. Deleting the active entry also resets its editor. Older local drafts are migrated to history on load.

## Read-only history and payment tracking
Open a history entry to view its totals and individual item breakdowns without changing receipt details. Mark eligible participants paid/unpaid; states autosave and the image labels paid people. Edit receipt returns to the calculator for that receipt. The bill payer and zero balances do not need reimbursement checkboxes. If an edit changes amounts or the payer, affected paid flags reset to avoid incorrect settlement status. Saved friends can be renamed, and existing groups can be renamed and have members changed. Renaming updates the contact and the active editor; previous receipts retain their names as snapshots.

## Share a receipt
Once the receipt is balanced, tap **Share receipt** to preview one compact portrait PNG. The image is at most 1080 × 1920 pixels and contains restaurant, date, totals, payer, each person's exact final responsibility, item shares, tax/tip/rounding and coverage. It automatically reflows and scales to fit the frame; unusually large receipts may need zooming to read every item.

Tap **Share image** to send the single image through the system share sheet on supported devices. Tap **Copy image** to copy a single PNG directly, or Download to save it. Copy text and manual Save buttons have been removed. History also has a direct share button for balanced receipts.

## Scan a receipt photo (v1.4)
Tap **Scan receipt photo** in Receipt details, then take a picture or choose a photo from your library. English OCR runs on the device using bundled Tesseract.js and a local language model; no image or receipt text is sent to an external service. Review the suggested item names, line totals, restaurant, date, subtotal and grand total. Edit or remove rows, add missing items, and choose whether to append or replace existing items. Assign imported items to people as usual. The existing validation and exact-cent reconciliation still apply.

Use a clear, well-lit photo with the entire receipt visible. If an image format cannot be decoded, try a JPEG or screenshot. OCR may misread prices or quantities, and discounts, tips added after printing, and unusual receipts need manual review. Blank detected fields leave existing receipt values unchanged. The original photo is not retained. The OCR files are included in docs/ocr and cached with the app for offline use.

## Update an existing GitHub Pages deployment
Replace the full contents of **docs/** in the existing repository (including **docs/ocr/** and **docs/assets/**). Keep the same GitHub Pages URL, branch and publishing folder. There is no need to uninstall the home screen app or clear Safari website data. Export a backup first. The new service worker replaces the old asset cache, not receipt data. For a new version, close/reopen or reload after GitHub Pages finishes publishing.

## Data & privacy
GitHub serves the app code only. Personal receipts are stored locally under this project's web address. Each phone, browser or home screen web app may have separate storage. Export and import from Settings to transfer data from a previous app or web version, move phones, or back up. Do not commit backup JSON. The storage key is independent of release versions. v1.4 attempts to migrate the original unscoped local storage key once, preserves the current scoped data, and maintains a second local recovery copy. Updates at the same URL should retain receipts, saved friends and groups. If browser website data was already erased, or you changed device/browser/origin, this cannot recover it without an exported backup.

## Develop and rebuild
The prebuilt docs folder requires no Node installation to publish. To edit the source, install Node 22+:
```bash
npm ci
npm test
npm run build
node scripts/check-pages.mjs
```
Commit and push both source and updated docs output. GitHub Pages republishes from the selected branch and directory. Run `npm run dev` for development; `npm run preview` for a local build preview.

The service worker caches a versioned complete build and isolates caches by project scope. For updates, reload or close and reopen after the new version has deployed.

## Validation
Twenty-four calculation, history, settlement, friend editing, image-model, clipboard, OCR parser, and storage tests passed; TypeScript and production build passed. Relative URLs, manifest scope, offline HTML, script and OCR asset requests, and per-repository cache isolation were checked with a mocked GitHub Pages scope. The image renderer was visually checked on the earlier standalone build and a long receipt was tested with single-image scaling. A generated English receipt image was also recognized using the bundled language model with Tesseract and verified against expected item prices and totals. Actual iPhone photo decoding, installation/sharing, browser OCR execution and deployment to your GitHub account have not been tested.
