---
name: managing-releases
description: Use when generating release notes, changelogs, or preparing a new software version release. Provides guidelines on writing simple, direct, and feature-focused release notes without unnecessary embellishments.
---
# Managing Releases

This skill defines the standards and processes for generating release notes and managing version releases.

## Core Directives

1. **Focus on Functionality**: When writing release notes, primarily describe the actual features and functional value delivered. Omit complex technical "Fixes & Optimizations" (修复与优化) unless explicitly requested, in order to keep the communication concise and user-centric.
2. **Simple and Direct Language (简单直接，去修饰)**: Use clear, straightforward language. Strictly avoid marketing speak, rhetorical flourishes, decorative adjectives, or overly emotional exclamations (e.g., avoid words like "焕然一新", "完美适配", "精致化"). Simply state *what* the feature is and *what* it does.
3. **Structured Format**: Use a clean Markdown structure with clear headings, bullet points, and bold text for key categorizations.

## Example Release Notes Format (Chinese)

```markdown
# [Project Name] [Version] 发版说明

这是 [Project Name] 的第 [X] 个版本。主要实现 [Brief Summary of 1-2 main functional areas].

## 核心功能

### 1. [Feature Category 1]
* [Direct description of feature 1]
* [Direct description of feature 2]

### 2. [Feature Category 2]
* **[Module A]**：[Description of what can be done in this module]
* **[Module B]**：[Description of what can be done in this module]
```

## Release Workflow Steps

1. **Review History**: Check `git log`, task checklists, or recent conversation summaries to accurately identify what was implemented in this version.
2. **Draft Content**: Write the release notes following the tone rules above (No fluff, just facts).
3. **Update Docs**: Save the release notes to an appropriate location, such as `docs/v[VERSION]_release_notes.md` or append them to a global `CHANGELOG.md`.
4. **Update Entrypoints**: If the release includes new deployments (e.g., Tencent EdgeOne bindings) or architecture changes, ensure the `README.md` is updated to reflect the most current access addresses and states.
