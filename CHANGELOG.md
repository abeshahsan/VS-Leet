# Changelog

All notable changes to the VS-Leet extension will be documented in this file.

## [Unreleased]

### Changed
- Sign-in opens the Microsoft Edge or Google Chrome already on your computer, so Chromium is no longer downloaded
- If neither browser can be opened, you can sign in by pasting the LeetCode cookie from your own browser ("Copy as cURL" or the `LEETCODE_SESSION` value)
- New command **VS-Leet: Sign In with Cookie** (also in the Problems view's `...` menu) to choose that way directly, for example when the browser sign-in doesn't work for you
- Chromium downloaded by earlier versions is no longer used. It is in `%LOCALAPPDATA%\ms-playwright` on Windows (`~/Library/Caches/ms-playwright` on macOS, `~/.cache/ms-playwright` on Linux), about 140 MB, and can be deleted by hand if no other tool on your computer uses Playwright
- Sign-in waits until LeetCode confirms you are signed in, and no longer checks in a tight loop while you type

### Removed
- Install/Uninstall Chromium commands
- Unused puppeteer packages; `playwright` replaced by the smaller `playwright-core`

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
