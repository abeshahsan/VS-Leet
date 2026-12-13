# Changelog

All notable changes to the VS-Leet extension will be documented in this file.

## [1.2.0] - 2026-12-13

### Changed
- The Problems view starts with a **Getting ready** list: sign in, and choose a solutions folder (the default or your own). Each step gets a tick when done, and the problem list shows once both are done
- No more folder popups at startup or every week; the folder is asked for only from the setup list, or when it can't be used
- New command **VS-Leet: Change Solutions Folder**
- Your LeetCode sign-in is now kept in VS Code's secret storage, which the system keychain encrypts (Windows Credential Manager, macOS Keychain, Linux Secret Service), instead of a plain settings file. A sign-in saved by an earlier version is moved there at the next start
- Starting VS Code offline no longer signs you out. The sign-in is removed only when LeetCode says it has expired; while LeetCode can't be reached, a yellow "You are offline" row shows at the top of the Problems view (click it to check again), the list stays, and VS-Leet checks again every minute
- Run and Submit check the solution file first. If it was deleted but is still open in the editor, it is saved back from the editor. If it is gone, the page says so and a message offers **Create It Again** (with the starter code) or **Choose Another Folder**
- After the solutions folder changes, the Run / Submit buttons work on the open problem's files in the new folder
- Sign-in opens the Microsoft Edge, Google Chrome or Brave already on your computer, in a fresh profile of its own (your own browser data is not used, and Edge does not sign that profile in to your Microsoft account). Chromium is no longer downloaded, and VS-Leet no longer ships Playwright: the download is about 0.1 MB instead of 3.5 MB
- If none of these browsers can be opened, you can sign in by pasting the LeetCode cookie from your own browser ("Copy as cURL" or the `LEETCODE_SESSION` value)
- New command **VS-Leet: Sign In with Cookie** (also in the Problems view's Account menu) to choose that way directly, for example when the browser sign-in doesn't work for you
- The Problems view's title bar has an **Account** menu (Open Profile on LeetCode and Sign Out when signed in; Sign In and Sign In with Cookie when signed out) and a **Settings** gear, which opens VS Code's Settings filtered to VS-Leet
- **Refresh Problems** button on the Problems row (shown on hover)
- Chromium downloaded by earlier versions is no longer used. It is in `%LOCALAPPDATA%\ms-playwright` on Windows (`~/Library/Caches/ms-playwright` on macOS, `~/.cache/ms-playwright` on Linux), about 140 MB, and can be deleted by hand if no other tool on your computer uses Playwright
- Sign-in waits until LeetCode confirms you are signed in, and no longer checks in a tight loop while you type
- Tag filter uses VS Code's own multi-select list (checkboxes, OK to apply), with the number of problems for each tag
- Each active filter (search, difficulty, tag) has a ✕ to remove it; clicking an active difficulty or tag row removes it too
- Difficulty filters show an outline circle in their colour when off, filled with a tick when on (VS Code's own icons)
- Calmer difficulty colours in the sidebar and on the problem page (about 4.5:1 against the background), with separate defaults for dark, light and high-contrast themes. They are VS-Leet's own theme colours (`vsleet.difficultyEasy`, `vsleet.difficultyMedium`, `vsleet.difficultyHard`), so a theme or `workbench.colorCustomizations` can change them
- The problem page has an **Open Solution** button, to bring the solution file back after closing it
- Run and Submit sit next to each other in the editor title bar, before VS Code's Run or Debug button
- Activity bar icon: thicker lines, filling the space like VS Code's own icons
- The problem list is saved between sessions: on start the saved list shows at once and is updated quietly in the background. **Refresh Problems** keeps the list on screen and shows "Updating…" on the Problems row until the new one is in. Sign Out and Clear Storage delete it
- While VS Code stays open, the problem list is also updated every hour (setting `vs-leet.listUpdateHours`, 0 turns it off); if the sidebar is hidden then, the update waits until you open it
- The problem list loads faster: when a list is shown already, all its pages are asked for at once. New setting `vs-leet.listParallelRequests` (default 24) for how many requests run at the same time
- Signing out cancels every LeetCode request in progress: loading the list, opening a problem, Run and Submit
- "Add Tag Filter" is now **Filter by Tags**, with a tag icon
- The **Default Language** setting (`vs-leet.defaultLanguage`) now works: every problem opens in it. Picking another language on a problem page changes that problem only (it used to change the language of every later problem). A language picked that way in an earlier version becomes the setting once, unless you set it already
- The extension page icon is the coloured logo (blue and orange brackets, green dot); it was a black and orange version
- If a problem fails to download, the problem page shows the error with a **Try again** button, also when another problem was on the page before (it used to keep showing that one)
- The solution file opens as a preview tab (italic title): the next problem's file replaces it, unless you typed in it or double-clicked its tab, so earlier solutions no longer pile up as tabs. VS-Leet no longer closes your other open editors
- The problem page tab shows the problem's name (it said "VS-Leet" for every problem) and the VS-Leet logo
- Premium problems say **Premium** in the sidebar and on the problem page. Without Premium, the page explains that LeetCode shares the problem only with subscribers and offers **Open on LeetCode**, instead of an empty description and test case
- The problem page is smaller and loads faster (the page's code is minified)

### Fixed
- In a narrow column, the problem title was cut down to "1. …"; now it wraps, and the language controls move to a second row
- The problem list showed only 100 problems: LeetCode now returns at most 100 per request, so the list loads in pages, with progress in the "Loading problems..." row
- If the problem list fails to load, the row offers a retry instead of saying "No problems found", and the error no longer repeats on every redraw
- If the solution file can't be created or opened (for example a file named `Solutions` is in the way), a message says so instead of failing silently, with **Choose Another Folder** and **Try Again**

### Removed
- Install/Uninstall Chromium commands
- Unused puppeteer packages; `playwright` replaced by the smaller `playwright-core`
- Unused packages `better-sqlite3`, `dotenv` and `open`
- Settings that had no effect: `vs-leet.autoShow`, `vs-leet.solutionFolder`, `vs-leet.showTopicTags`, `vs-leet.workspaceFolder`

## [1.0.3] - 2025-12-19

### Changed
- Extension now activates only when clicking the activity bar icon (lazy loading)
- Improved logo design with better visibility at small sizes

### Fixed
- Login flow stability improvements
- Activity bar icon rendering issues
- Missing command definitions

## [1.0.2] - 2025-12-15

### Added
- Enhanced problem filtering capabilities
- Better error handling for submission flow

### Fixed
- Bug fixes and performance optimizations

## [1.0.1] - 2025-12-10

### Fixed
- Minor bug fixes
- Improved error messages

## [1.0.0] - 2025-12-01

### Added
- Initial release of VS-Leet
- Browse LeetCode problems from activity bar
- Filter by difficulty and tags
- Run test cases directly in VS Code
- Submit solutions to LeetCode
- Persistent login with Chromium automation
- Multi-language support (C++, Java, Python, JavaScript, TypeScript, and more)
- Automatic solution file management
