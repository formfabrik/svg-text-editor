# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.0] - 2026-12-04

### Added

- Searchable, categorized emoji picker for the inline and floating toolbars.
- Configurable emoji font family via `emojiFontFamily`, with font loading support.
- `insertText(text, format)` API for inserting text at the cursor or replacing a selection.
- English and German localization for the editor, toolbar, errors and playground, selectable through `locale`.

### Changed

- English (`en-us`) is now the default interface language; use `locale="de-de"` for German.
- Character and selection indices use grapheme clusters when `Intl.Segmenter` is available; otherwise they use Unicode code points.
- Code comments and playground example text are now in English.

### Fixed

- Combined emojis can be navigated and deleted as a unit when grapheme segmentation is available.

## [1.2.0] - 2026-12-03

### Added

- Searchable font menu with configurable SVG previews and lazy loading of font files.
- Font loading error notifications and `waitForFonts()` for export readiness.
- Documentation for storing and restoring text, alignment, line height and curve settings together.

### Changed

- The playground displays the embedded editor's current content and layout snapshot, including curve parameters.
- npm releases use the `latest` distribution tag.

### Fixed

- Text effects render in Firefox and preserve character positions when effects are mixed.

## [1.1.0] - 2026-12-01

### Added

- Curved text support for straight, arc and circle layouts.
- Whole-text-box curve controls for the inline and floating toolbars.
- Signed arc and circle angles, configurable circle start angles and circle direction.
- Overflow reporting for curved text through the core callback and Vue `overflow` event.
- Curved layout data and SVG path data in `getLayoutSnapshot()`.

### Changed

- Updated effect button and preview colors for improved active-state visibility.

## [1.0.0] - 2026-11-27

### Added

- Text outline options with configurable color and width, plus letter spacing.
- Advanced text settings for line height and letter spacing.
- Native SVG text effects: shadow, glow and echo.

### Fixed

- Corrected the package license metadata to MIT.

## [1.0.0-beta.2] - 2026-10-07

### Added

- Text alignment and font size options to `SvgRichTextEditor`.

### Fixed

- Corrected the GitHub repository URL in package metadata.

## [1.0.0-beta.1] - 2026-10-07

- Initial beta release.
