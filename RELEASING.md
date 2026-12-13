# Releasing VS-Leet

How a new version goes out. Run everything from the repo root.

## Before you start
- Everything for the release is committed on `master`, and the working tree is clean.
- Lint and a production build pass:
  ```
  npx eslint core extension.js
  npm run compile:production
  ```
- `CHANGELOG.md`: the changes are listed under the new version's heading, `## [x.y.z] - YYYY-MM-DD` (rename "Unreleased" if it is there).
- `README.md`: add a short entry for the new version under "Release Notes".

## Steps
1. **Bump the version** (updates `package.json` and `package-lock.json`, no git tag yet):
   ```
   npm version x.y.z --no-git-tag-version
   ```
2. **Package.** Writes `releases/vs-leet-x.y.z.vsix`; git tracks the files in `releases/`.
   ```
   npm run package
   ```
   Check the file: about 0.1 MB and 16 files. List it with `unzip -l releases/vs-leet-x.y.z.vsix`.
3. **Commit and push:**
   ```
   git add CHANGELOG.md README.md package.json package-lock.json releases/vs-leet-x.y.z.vsix
   git commit -m "build: version x.y.z"
   git push origin master
   ```
4. **Tag and GitHub release**, with the `.vsix` attached and the version's changelog section as the notes:
   ```
   git tag -a vx.y.z -m "VS-Leet x.y.z"
   git push origin vx.y.z
   gh release create vx.y.z releases/vs-leet-x.y.z.vsix --title "VS-Leet x.y.z" --notes-file <notes.md>
   ```
5. **Publish to the VS Code Marketplace.** This publishes exactly the file that was packaged and committed:
   ```
   npx @vscode/vsce publish --packagePath releases/vs-leet-x.y.z.vsix
   ```
6. **Check the listing.** After a few minutes, `npx @vscode/vsce show abeshahsan.vs-leet` shows the new version; the page is https://marketplace.visualstudio.com/items?itemName=abeshahsan.vs-leet

## Marketplace login
- Publisher: `abeshahsan`. Log in once per PC with `npx @vscode/vsce login abeshahsan`; the login stays saved.
- The token is an Azure DevOps personal access token (https://dev.azure.com → User settings → Personal access tokens) with the scope **Marketplace → Manage**. It is not created in the Azure Portal, which doesn't accept personal Microsoft accounts.
- When the token expires, `vsce publish` fails with 401. Make a new token and log in again.
- Never commit the token or paste it anywhere else.

## Version numbers
- `x.y.Z` for fixes only, `x.Y.0` for new features or changed behaviour, `X.0.0` for big changes that break how people use it.
