# Split Calculator · GitHub Pages PWA

Offline-capable mobile-first React + TypeScript receipt splitting app in sage green and cream. No backend, login, server, external API or tracking. Your personal receipts, drafts, friends and groups remain in local browser storage. The production build is included in **docs/**.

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

## Scan a receipt photo (v1.5)
Tap **Scan receipt photo** in Receipt details, then take a picture or choose a photo from your library. The scanner detects paper edges and shows a four-corner crop. Drag each handle to the paper corners, rotate if necessary, and tap **Enhance & scan**. Bundled OpenCV.js applies perspective correction, lighting/shadow normalization, and adaptive thresholding. English OCR runs on the device using bundled Tesseract.js and a local language model; no image or receipt text is sent to an external service. Two or three recognition passes compare the corrected grayscale, high-contrast and (if needed) color images. Word positions help associate line descriptions with prices. The scanner ranks candidates by confidence, detected totals and subtotal agreement, and flags some uncertain/conflicting rows. Review the suggested item names, line totals, restaurant, date, subtotal and grand total. Edit or remove rows, add missing items, and choose whether to append or replace existing items. Assign imported items to people as usual. The existing validation and exact-cent reconciliation still apply.

Use a clear, well-lit photo with the entire receipt visible. If an image format cannot be decoded, try a JPEG or screenshot. OCR may misread prices or quantities, and discounts, tips added after printing, and unusual receipts need manual review. Blank detected fields leave existing receipt values unchanged. Starting in v1.9, the original photo is saved as an attachment when you import items. The OpenCV and OCR files are included in docs/ocr and cached with the app for offline use (the initial online installation is larger, about 18 MB uncompressed). The edge detector is heuristic; if it picks the wrong object use Full photo or move the handles. Blurred, clipped or unreadable receipt text cannot be reliably recovered.

## Original receipt photo attachments (v1.9)

Scanned receipts automatically retain the original image you selected when you import items; the processed/cropped image is used only for recognition. For manually entered receipts, use **Receipt photos > Attach photo** or **Camera** to save an image without scanning or changing any line items, totals, assignments or payment balances. Multiple attachments are supported (up to 25 MB each).

Open a saved receipt from **History**, then tap a photo under **Receipt photos** to view, zoom or download the original. To add or remove attachments on a saved receipt, tap **Edit receipt** first. Deleting a receipt also removes its associated photos. The original images are not included in the generated itemized sharing image.

The original image bytes are stored in IndexedDB on your device, separate from the receipt metadata in localStorage. **Settings > Export backup** includes both receipts and photos, so the new JSON backup can be restored on another device. Legacy backups without photos remain importable. Keep the same GitHub Pages URL and export backups regularly; browser data can still be cleared or evicted. Photos discarded by older versions cannot be recovered from existing receipt records. Image preview depends on browser format support; download remains available when a preview cannot be decoded.

## Unified friend balances and receipt payments (v1.7)

Open **Balances** to see how much friends owe you and how much you owe them. Select a friend for their running balance, included receipt shares and manual transactions. A balanced receipt with a selected payer contributes only the amount between Me and that friend. The existing exact-cent calculation and pay-on-behalf allocations are respected. Each receipt is counted once even when it is the active draft; incomplete receipts, receipts with no payer and receipts between other people are excluded. Me is identified by the built-in contact (which may be renamed but cannot be removed).

Use **Add transaction** to record a purchase for a friend, a purchase they made for you, a payment received, or a payment sent. Enter the exact dollar amount: no tax/tip multiplier is applied. You can edit or delete these entries. Record full payment prefills the current net amount, but requires saving the transaction. Share balance creates a friend-only statement image. A negative balance means you owe them.

**One unified payment ledger:** a payment or credit entered in Balances automatically offsets outstanding obligations, oldest first (including flat transactions and reciprocal receipts). Receipt-specific payments are allocated to their selected receipt first. History shows paid, partial, and remaining amounts; **Mark paid** records only the remaining share, and a fully covered share cannot be marked paid again. Undo receipt payment removes the payment(s) recorded directly against that receipt; payments/credits entered generally in Balances can be edited or deleted there, and all allocations recalculate. A full balance payment automatically covers remaining obligations. Receipt deletion/editing preserves actual recorded payments; any excess becomes a friend credit or offsets another outstanding entry. Third-party-only payments still have their independent manual paid status.

The new version converts old personal receipt paid flags to linked payment records on load/import without changing the prior net balance. It retains other people's paid flags, historical receipts, existing manual transactions, and storage keys. If the same real-world payment was already logged twice in a past version, the app cannot identify that automatically; inspect and delete the duplicate transaction. Do not intentionally log the same bank transfer twice. The UI warns before a new payment creates an overpayment credit. Transactions are included in local autosave, recovery and JSON backup. Older backups remain readable.

## Custom friend order and occasional friends (v1.8)

Open **Friends** and tap **Reorder**. Use the up/down arrows to set the order in either friend section, then tap Done. Frequent friends appear in that order on the receipt picker. Tap **Occasional** on someone you rarely split with to move them into the collapsed **Other friends** section when creating a receipt; use **Frequent** to bring them back. Searching with Find or add a person matches both sections, including hidden occasional friends. Selecting a saved group still adds all its members, including occasional friends. Name, contact identity, transaction history and previously saved receipts do not change. The Me contact stays in the frequent section. Ordering and frequency preferences autosave and are included in backups.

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
Fifty-six photo attachment, calculation, friend preference, running balance, unified allocation, migration, history, settlement, friend editing, image-model, clipboard, OCR parser, crop geometry, spatial grouping, candidate ranking, and storage tests passed; TypeScript and production build passed. Relative URLs, manifest scope, offline HTML, script and OCR asset requests, and per-repository cache isolation were checked with a mocked GitHub Pages scope. The image renderer was visually checked on the earlier standalone build and a long receipt was tested with single-image scaling. A generated English receipt tilted in perspective with a strong diagonal shadow was detected, rectified, enhanced, and recognized using the bundled OpenCV.js and Tesseract language model in Node with a canvas adapter. All three item prices, the subtotal ($26.50), and grand total ($33.50) matched. This was not a browser/UI test. Photo attachment persistence, exact-byte backup and restore, photo-only receipt history, and unchanged calculations and ledger status were verified with automated IndexedDB tests. Actual iPhone photo decoding, installation/sharing, browser OCR execution and deployment to your GitHub account have not been tested.
