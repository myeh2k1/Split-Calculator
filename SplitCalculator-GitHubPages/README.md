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

## Share a receipt
When the receipt is balanced, tap **Share receipt** and review the actual PNG. Tap **Share image** to send it through the system share sheet on supported devices, or **Download PNG** to save it. Very long receipts paginate into separate images; share all or individual pages. Copy text is also available. History contains a direct share button for each saved receipt.

Images include the receipt's subtotal, tax/tip adjustments, grand total, payer, payment summary, each person's item breakdown, shared portions, item subtotal, tax/tip/rounding, payment coverage, and final responsibility. All displayed original item shares sum to the original subtotal; adjustment lines include minor cent reconciliation and final payments always sum to the grand total.

## Data & privacy
GitHub serves the app code only. Personal receipts are stored locally under this project's web address. Each phone, browser or home screen web app may have separate storage. Export and import from Settings to transfer data from a previous app or web version, move phones, or back up. Do not commit backup JSON.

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
Eight calculation and image-model tests passed; TypeScript and production build passed. Relative URLs, manifest scope, an offline HTML and script request, and per-repository cache isolation were checked with a mocked GitHub Pages scope. The image renderer was visually checked on the earlier standalone build and long receipt pagination was tested. Actual iPhone installation/sharing and deployment to your GitHub account have not been tested.
