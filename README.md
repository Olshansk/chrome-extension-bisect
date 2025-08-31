# Extension Bisect Manager <!-- omit in toc -->

Chrome extension for managing and bisecting extensions to identify problematic ones affecting web page rendering.

## Table of Contents <!-- omit in toc -->

- [Features](#features)
- [Installation](#installation)
- [Usage](#usage)
  - [Basic Extension Management](#basic-extension-management)
  - [Bisect Mode](#bisect-mode)

## Features

- View all installed Chrome extensions with toggle switches
- Enable/disable extensions individually
- Bulk enable/disable all extensions
- Search/filter extensions by name
- **Bisect Mode**: Automatically identify problematic extensions using binary search

## Installation

1. Generate icons:
   ```bash
   # Open create_icons.html in Chrome and save the generated icons
   # Or create placeholder icons manually (16x16, 48x48, 128x128 PNG files)
   ```

2. Load the extension:
   - Open Chrome and navigate to `chrome://extensions/`
   - Enable "Developer mode" (top right)
   - Click "Load unpacked"
   - Select this directory

## Usage

### Basic Extension Management

1. Click the extension icon in Chrome toolbar
2. Toggle individual extensions on/off using the switches
3. Use search box to filter extensions
4. Use "Enable All" or "Disable All" for bulk actions

### Bisect Mode

When a webpage isn't rendering correctly:

1. Click "Start Bisect"
2. The extension will disable half of your enabled extensions
3. Check if the webpage issue is fixed:
   - **Works Fine**: Problem was in the disabled group
   - **Still Broken**: Problem is in the enabled group
4. Extension continues narrowing down until the problematic extension is found
5. The process typically takes log₂(n) steps where n = number of extensions