# VS-Leet

Solve and manage LeetCode problems directly from Visual Studio Code.

VS-Leet brings the complete LeetCode workflow into your editor, allowing you to browse problems, write solutions, run tests, and submit — all without leaving VS Code. Perfect for interview preparation, competitive programming practice, and daily coding challenges.

---

## Features

- **Browse LeetCode problems** from the activity bar sidebar
- **Filter by difficulty** (Easy, Medium, Hard) and search by tags
- **Open problem descriptions** directly in the editor with syntax highlighting
- **Write solutions** in your preferred language (C++, Java, Python, JavaScript, TypeScript, and more)
- **Run test cases** with instant feedback on results
- **Submit solutions** directly to LeetCode with real-time verdict
- **Track progress** with solved/attempted status indicators
- **Automatic solution saving** to your workspace
- **Persistent login** — authenticate once and stay signed in

---

## Usage

1. Click the **VS-Leet icon** in the activity bar (left sidebar)
2. Sign in with your LeetCode account when prompted
3. Browse problems, filter by difficulty, or search by tags
4. Click on a problem to open it in the editor
5. Write your solution and run test cases
6. Submit when ready!

### Install from a .vsix

Each build is kept in the [`releases`](https://github.com/abeshahsan/VS-Leet/tree/master/releases) folder of the repository. In VS Code, open the Extensions view, then **...** → **Install from VSIX...**, or run `code --install-extension vs-leet-1.1.0.vsix`.

---

## Configuration

- **Solutions folder:** the first time, VS-Leet asks where to save your solutions, and checks again once a week. If the folder can't be used, the error message lets you choose another one.
- **Language:** every problem opens in the **Default Language** setting (the gear in the Problems view opens VS-Leet's settings). Picking another language on a problem page changes that problem only.

---

## Requirements

- Visual Studio Code version 1.90.0 or higher
- Active LeetCode account
- Internet connection for problem syncing and submission

---

## Known Limitations

- Sign-in opens Microsoft Edge, Google Chrome or Brave, in a fresh profile of its own. If none of them is available (for example in a remote window), you can paste the LeetCode cookie from your own browser instead. You can also choose this directly with **VS-Leet: Sign In with Cookie**
- Some premium LeetCode features may not be available
- Submission feedback depends on LeetCode server response times

---

## Release Notes

### 1.2.0
- Faster start-up and problem list; the list is kept and updated in the background
- Sign-in through Edge, Chrome or Brave without extra downloads (package 0.1 MB instead of 3.5 MB)
- Your sign-in is stored encrypted in the system keychain
- Starting offline keeps you signed in and shows "You are offline"
- Faster Run and Submit results

See CHANGELOG.md for the full list.

### 1.0.3
- Improved login flow stability
- Enhanced problem filtering
- Bug fixes and performance improvements

### 1.0.0
- Initial release of VS-Leet

---

## Support & Contributing

Found a bug or have a feature request? Open an issue on GitHub:  
**GitHub:** https://github.com/abeshahsan/VS-Leet

---

## License

MIT License — See [LICENSE](LICENSE) for details

---

**Enjoy coding with VS-Leet!** 🚀
