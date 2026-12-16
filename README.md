<p align="center">
  <img src="assets/readme/hero-dark.svg?v=3#gh-dark-mode-only" width="272" alt="DayMark">
  <img src="assets/readme/hero.svg?v=3#gh-light-mode-only" width="272" alt="DayMark">
  <br>
  <strong>Record your day. See your progress.</strong><br>
  Work journal, projects, and hours in one HTML file.<br>
  <sub>No installation · No account · Local data</sub><br><br>
  <strong><a href="https://cmyk-labs.github.io/DayMark/?lang=en">Try the demo</a></strong> &nbsp;·&nbsp;
  <a href="https://github.com/cmyk-labs/DayMark/releases/latest/download/DayMark.html">Download</a> &nbsp;|&nbsp;
  English · <a href="README.zh-CN.md">简体中文</a>
</p>

## What is DayMark?

DayMark is a lightweight local work journal that brings your notes, projects, and work hours together. Keep daily records, follow progress by project, and turn a period of work into a summary.

The entire app is a single `DayMark.html` file that opens in desktop Chrome or Edge. No installation or account is needed, and your records stay in the local folder you choose.

<a id="features"></a>

## Highlights

- **Daily work journal:** Write dated notes with lists, checkboxes, bold text, highlights, links, and tables. Find past work with keyword search and project filters.
- **Multiple projects and longer tasks:** Record several projects on the same day, or merge related entries across dates and split them later. Multiple entries do not double-count daily hours.
- **Project management:** Create groups, filter active, paused, or completed projects, and keep descriptions, version history, and related work in one place.
- **Attendance and work hours:** Record clock-in and clock-out times, set standard hours and lunch breaks, and track shifts across midnight. Review daily, weekly, and monthly hours and overtime.
- **Year in review:** See attendance, time off, public holidays, and weekend overtime across twelve months. Select a date to return to its records.
- **Summaries and exports:** Prepare weekly, biweekly, or custom-period summaries by project or date. Copy or download Markdown, or export selected records to Excel with merged cells preserved.
- **History and draft recovery:** Browse and restore earlier versions, recover available drafts after an interruption, and review conflicting changes before overwriting records.
- **Stats** shows a work heatmap, monthly hours and overtime, year-over-year changes and days by project. Use the search filters to follow up on tasks, insert templates while writing, and open the save status for backup and recovery.
- **A tiny break:** Tap the logo in the About panel for playful feedback and combo effects—a little pause in your workday.

Switch between English and Simplified Chinese, or between light and dark themes. Changing the interface language does not translate your notes or project names.

<a id="overview"></a>
<a id="product-overview"></a>

## A look inside

Four connected views for your journal, projects, hours, and year. Screenshots use fictional sample data and follow your GitHub theme. Select an image for a closer look.

<table>
  <tr>
    <td width="50%" align="center">
      <strong>Work journal</strong><br>
      <a href="assets/screenshots/work-en-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/work-en-dark.png"><img src="assets/screenshots/work-en-light.png" width="100%" alt="Work journal"></picture></a>
    </td>
    <td width="50%" align="center">
      <strong>Projects</strong><br>
      <a href="assets/screenshots/projects-en-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/projects-en-dark.png"><img src="assets/screenshots/projects-en-light.png" width="100%" alt="Projects"></picture></a>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <strong>Work hours</strong><br>
      <a href="assets/screenshots/hours-en-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/hours-en-dark.png"><img src="assets/screenshots/hours-en-light.png" width="100%" alt="Work hours"></picture></a>
    </td>
    <td width="50%" align="center">
      <strong>Year overview</strong><br>
      <a href="assets/screenshots/year-en-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/year-en-dark.png"><img src="assets/screenshots/year-en-light.png" width="100%" alt="Year overview"></picture></a>
    </td>
  </tr>
</table>

<a id="modes"></a>
<a id="quick-start"></a>
<a id="get-started"></a>

## Get started

[Release notes](https://github.com/cmyk-labs/DayMark/releases)

1. **Download the file.** Save [DayMark.html](https://github.com/cmyk-labs/DayMark/releases/latest/download/DayMark.html) in a dedicated folder.
2. **Open it and connect the folder.** Open the file in desktop Chrome or Edge, click **Choose folder**, and grant access to the folder containing the app.
3. **Start recording.** Confirm your start date and work schedule, then double-click a cell to write. Check that the top-right status says **Saved** before closing the page.

For daily use, download only `DayMark.html`. You do not need the source repository, Node.js, or other dependencies. DayMark creates a `daymark-data/` folder inside your chosen folder to store your records.

Want to try it first? Open the [online demo](https://cmyk-labs.github.io/DayMark/?lang=en) without granting access to local files. It uses sample data and **resets on reload**. For your own records, use desktop Chrome or Edge with a local folder.

See the [Quickstart guide](docs/quickstart.md) for shortcuts, settings, and upgrades from older versions. Detailed guides are currently in Chinese.

<a id="how-it-works"></a>

## Data and backups

After the first connection, your working folder looks like this:

```text
Your working folder/
├─ DayMark.html       # Open this file to use the app
└─ daymark-data/      # Created automatically: records, settings, and history
```

DayMark manages the data folder automatically. You do not need to create or edit its internal files.

- **Where are my records?** In the local `daymark-data/` folder. Browser storage helps recover drafts after an interruption; it does not replace saved files.
- **How do I back up or move to another computer?** Wait for **Saved**, close the page, then copy `DayMark.html` and the entire `daymark-data/` folder to another location or device. Built-in history helps recover earlier edits, but is not a substitute for a separate backup.
- **Are exports a backup?** Excel and Markdown are useful for sharing and summaries, but cannot replace a backup of the complete data folder.

See the [storage guide](docs/storage.md) for file organization and recovery details.

<a id="faq"></a>

The demo switches sample projects, entries and tasks with the interface language. Edits stay separate until reset or reload. In the downloaded app, switching languages preserves your original text.

## Frequently asked questions

- **Can I use it on my phone?** You can explore the online demo. Saving your own records to a local folder requires desktop Chrome or Edge; mobile browsers do not support this local-folder workflow. Demo data resets on reload.
- **How do I hear about releases?** In an official release, click DayMark → Updates to check now or opt into daily checks. On [GitHub](https://github.com/cmyk-labs/DayMark), choose Watch → Custom → Releases for notifications.
- **How do I upgrade?** Choose **Update now** and reload when prompted. For your first upgrade from an older version or if the browser blocks installation, use the manual steps below. Wait for **Saved**, close the old page, and back up the entire working folder. Replace the old `DayMark.html` with the new version, keeping the complete `daymark-data/` folder. Open the new version, grant access to the original folder again if prompted, and check your records. Do not edit with old and new pages at the same time. See the [upgrade steps](docs/quickstart.md#upgrade).
- **Do I need an internet connection?** You can record work offline. Manual and optional daily checks request public release metadata from GitHub Pages. The app downloads an update only after approval and does not send your records. When a year's Chinese public holiday schedule is missing, DayMark fetches the public schedule without sending your work records. If the request fails, it falls back to weekend rules.

<a id="ai-workflow"></a>

## Optional AI assistance

If you use Codex, Claude Code, or Cursor, you can ask an agent to review sources you authorize and draft your work log. **Verify the facts and approve the draft before publishing.** DayMark then applies the update request, and the saved result must be checked. When using a cloud AI service, submitted material may leave your computer; confirm what you are willing to share first.

See the [AI workflow](docs/ai-workflow.md) and [preferences template](USER.example.md). DayMark itself works without any AI service.

<a id="development"></a>

## Development

The main source repository folders are shown below. These development files are not needed for daily use.

```text
DayMark/
├─ DayMark.html         # Standalone app
├─ assets/              # Brand assets and screenshots
├─ docs/                # User and maintenance guides
│  ├─ quickstart.md     # Setup, daily use, backups, and upgrades
│  ├─ report-style.md   # Work-log structure and writing style
│  ├─ ai-workflow.md    # AI review, draft approval, and update publishing
│  ├─ storage.md        # Data folders, saving, and history recovery
│  ├─ development.md    # Source maintenance, builds, and development rules
│  └─ testing.md        # Test setup, regressions, and temporary files
├─ test/
│  ├─ stable/           # Development sources, tools, regressions, and synthetic fixtures
│  └─ temp/             # Local temporary files, excluded from version control
└─ package.json         # Development scripts and test dependencies
```

`test/stable/src/` stores module source files used during development. The build commands combine and embed the application modules into `DayMark.html`. The final app is a single, standalone HTML file; using it requires neither these development sources nor the build tools.

Development checks require Node.js 20+. After editing a module, run these commands to update the single-file app and verify consistency:

```bash
npm run build
npm run build:check
npm run check:docs
```

Documentation-only edits do not require rebuilding the app. See the [development guide](docs/development.md) and [testing guide](docs/testing.md) for dependency setup, demo builds, and browser tests. Tests use only synthetic data, never personal records or private settings.

<a id="documentation"></a>

## Documentation

| What you need | Guide |
| --- | --- |
| Getting started, shortcuts, settings, and backups | [Quickstart](docs/quickstart.md) |
| Writing work logs and reviewing AI-assisted drafts | [Writing guide](docs/report-style.md) · [AI workflow](docs/ai-workflow.md) |
| Saving files, restoring history, and external updates | [Storage](docs/storage.md) |
| Building, testing, and contributing | [Development](docs/development.md) · [Testing](docs/testing.md) · [Contributing rules](AGENTS.md) |

<a id="license"></a>

## License

Developed by [CMYK Labs](https://github.com/cmyk-labs) and released under the [MIT License](LICENSE). See [third-party notices](licenses/README.md) for icons, design references, and holiday data, and [assets/README.md](assets/README.md) for presentation assets.
