# Contribute to the Saveetha campus tour

## Report what looks wrong

[Check existing reports](https://github.com/Visalan-H/saveetha-campus-tour/issues). Add evidence to a match. For a new report, select **Help us improve this place** in the tour. The preview stays on your device. Select **Include view** to attach the current frame, or use the upload icon to choose a screenshot. **Add photos** accepts up to three campus photos. Select **Add my name** for optional public credit. Use **Remove** to clear it. Choose **Post from my GitHub account** to open a draft with your place and description. Review the draft and attach your photos on GitHub. Use **Save tour view** to download the preview first. If the service is unavailable, [open a visual report](https://github.com/Visalan-H/saveetha-campus-tour/issues/new?template=visual-report.yml) with a GitHub account. Describe what the tour shows and what you saw on campus. A screenshot and a photo from a similar angle are especially helpful. Read the [photo rules](#photo-and-evidence-standard) before attaching anything. You can stop here or fix it yourself.

## Contribute code

Only code changes to the 3D world require a claim. This includes geometry, placement, materials, lighting, vegetation, movement and collisions. Reports, photo contributions, documentation, interface work, tests alone and repository tooling need no claim. If a change grows to include the world, reserve that part before starting it.

1. For 3D world code, search for similar issues first. [Claim the matching issue](#reserve-one-task) or open and claim one if none exists. For other contributions, skip this step.
2. Start a task branch from the latest main. Use a fork if you lack write access. Keep the diff focused and follow the code standards below.
3. Run the relevant checks and open a pull request for review. Link the claimed issue for world changes. Only maintainers merge or deploy. Never push directly to main or rewrite shared history.

### Reserve one task

Search [open issues](https://github.com/Visalan-H/saveetha-campus-tour/issues) for the location and the problem. Check other names for the same place, recent comments and active branches. Use one issue per task and a single named lead per team. If someone already started, offer evidence on their issue or pick another task. Ask the maintainer to resolve overlapping issues before you proceed.

1. If nothing matches, open an issue with a short scope, expected result and likely files. Announce your plan before starting. Never include private photos or personal data.
2. On an open issue with no owner, post `/claim` as the entire comment from your own account. The workflow processes requests one at a time per issue. If you use an assistant, it must have your permission before it posts.
3. Refresh the open issue. Start as soon as **only your name** appears under Assignees. You do not need separate maintainer approval. If the issue stays unassigned or has several owners, ask the maintainer to assign one lead before you start.
4. Share your branch name on the issue. Keep the assignment during review. For a handoff, leave progress, branch and remaining work in a comment, then post `/release` separately. Verify the assignment cleared. A maintainer can resolve an abandoned task. Close completed issues after merge.

The bot coordinates claims on one issue. It cannot detect duplicate tickets or block an edit on a student's computer. Only the assignee should use the task branch. Split independent work into distinct issues with agreed boundaries.

For example, two students might call the same task “canteen roof” and “white canopy supports.” Check both phrases before creating a ticket. If the scope overlaps, keep one lead.

### First code change

Install Git, Node.js with npm (Node 22 is a known working version), and Chrome or Edge with WebGL 2. With repository access, run these commands from your projects folder.

```sh
git clone https://github.com/Visalan-H/saveetha-campus-tour.git
cd saveetha-campus-tour
git switch -c test/gallery-boundary
npm ci
npm run build
npm test
npm run smoke
```

For later tasks, start from a clean working tree. Run `git switch main`, then `git pull --ff-only` and create a fresh branch. Open the root `index.html` in your browser. You can run the tour and tests without the local photo archive.

## Code standards

These conventions apply to new and edited code. Leave unrelated formatting alone.

- Write vanilla JavaScript with ES modules and explicit relative imports. Use two spaces, single quotes and semicolons. Prefer `const`. Use `let` for reassignment. Use camelCase for functions and variables, PascalCase for classes, and UPPER_SNAKE_CASE for shared constants.
- Name functions for what they do. Keep each function focused. Explain units, constraints and non-obvious decisions in comments. Avoid comments that repeat the code.
- Share dimensions between visible geometry, collision shapes and walk heights. Use metres, positive Y for height and X/Z for the ground. Use `blockToWorld` and `worldToBlock` for the rotated college. Do not copy coordinates into multiple modules.
- Reuse materials and geometry. Batch or instance repeated objects when practical. Use seeded randomness from `src/rng.js` for repeatable placement. Avoid per-frame allocations and scene rebuilds in the render loop.
- Preserve low, mid and high quality settings, keyboard and touch controls, and offline use. Discuss new dependencies or large assets first. Record the source and license for any shipped asset.
- Edit source files. Rebuild the tracked root `index.html` with `npm run build` when its inputs change. Never hand-edit the generated file. Keep the lockfile consistent with dependency changes.

## Photo and evidence standard

Use the [phone guide](https://campus.visalan.me/?walk=1) where photography is permitted. It keeps your notes and photos on your device. Only select copies safe for public use. Direct GitHub attachments are **public immediately**. The tour submits selected copies when you press send. An upload may be visible even if issue creation fails.

- Only upload your own or explicitly authorized copies to issues or comments. Get permission to publish. Remove GPS metadata and crop or blur faces, ID cards, plates, screens and records before uploading. When unsure, describe the difference in text.
- Use JPEG or PNG and short MP4 clips, up to 10 MB per file for this project. See [GitHub attachment limits](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files).
- Keep personal archives, scraped images and private comparison files off GitHub. Never commit media or embed it in the tour. Link to the public issue from your PR.

When known, include the date, floor, starting landmark, direction and photo identifier. For a route, show every turn with a common feature in adjacent frames. Record measured distances with units. Label step counts as estimates.

Example field note (illustrative)

> Garden court, ground floor, frame G04. Facing the long planter from the lobby-side passage. The rail is visible above it. The photo does not show how to reach that rail.

Separate what you observed from what you inferred. Record unknowns. A video cut cannot prove two rooms are adjacent. Keep raw media, personal notes and comparison files out of commits and public issues. Never upload the archive or private pack to a website.

## Before review

- For site changes run `npm run build`, `npm test` and `npm run smoke`. The smoke check needs Chrome or Edge. Set `CHROME` to its executable if needed. A skipped check is unverified. Report skips and failures. Pushes to this repository also run the [BrowserStack check](#browserstack-student-setup) on real phones. Pushes to a fork do not, so a maintainer must run it from a branch here.
- Add a focused regression test for changed behavior. For geometry, verify collisions, walk heights and nearby destinations. Test both keyboard and touch when controls change.
- For visual edits capture matching before and after views at the same camera, viewport and quality. Report device, browser, draw calls and triangles for comparable views. Include real phone or MX550 results when available. State which devices you could not check.
- For guide edits verify the existing checklist and notes survive a reload. Test photo import, enlargement and removal. Confirm no private pictures enter the build.
- For documentation only, verify links, examples and `git diff --check`. Inspect `git status` and `git diff --cached` before each commit. Stage specific paths. Keep one purpose per commit and use a short imperative subject such as `Check gallery walking bounds`.

When you have write access, publish only your task branch with `git push -u origin HEAD`. Send the maintainer the branch name and the review note below. Without write access, use a fork for code changes and share the branch for review. Keep photos out of Git, including forks.

### Review note

- Task and branch
- What changed and why
- Evidence, estimates and unresolved questions
- How to reproduce the result
- Checks passed, skipped or failed
- Private comparison views and performance impact, when relevant

## How the team reviews work

For 3D world code, check ownership before starting. Reproduce an existing report and add evidence there when possible. Keep each submission focused on one problem. Get agreement before adding a feature or changing a shared interface outside the claimed scope. Students can help by reproducing bugs and testing fixes even without write access.

Use any editor or assistant, or work by hand. No personal skills or paid tools are required. The [shared workflow](AGENTS.md#shared-skills) includes four short guides in this repository. If your assistant does not discover them, ask it to read AGENTS.md before starting. Explain your own changes and remove unused code, speculative features, duplicate helpers and unrelated edits before review.

### Check your branch

Run `npm run check:changed` from the project root before sharing your work. This checks paths and JavaScript syntax against the common ancestor with `origin/main`, checks Git whitespace, compares the standalone page with a fresh build in memory and runs the unit tests. It includes local edits. If your page is stale, run `npm run build` and inspect the result. To compare against a different base, set `CHECK_BASE` to a local Git ref.

The private file check catches changes under research directories, common credential filenames and unapproved embedded images. It does not detect every secret or enforce every style choice. Check your staged diff yourself. Keep images out of Git. Generate materials in code. The one exception is the pair of surface photo files listed in [tools/surface-photos.md](tools/surface-photos.md). They hold CC0 photographs only, never campus or community photos.

### Send evidence for review

Open a pull request using the [review template](.github/pull_request_template.md). Attach matching model screenshots for visual changes. Give concrete observations. For example, report that you walked up the entry ramp, entered the lobby, returned outside and saw no jump in floor height. For motion changes, attach a short clip of the model. Name a nearby feature that could have broken and how you checked it.

### Maintainer checks

The Campus checks workflow runs on branch pushes and pull requests to the default branch. It repeats the local checks and exercises browser navigation. It takes no screenshots and does not deploy. A missing Chrome executable fails the automated run. A separate BrowserStack check opens the tour on real phones. Review accessibility, campus evidence, style and actual device performance separately.

Review changes to the workflow, dependency scripts, build and tests before trusting a green result. The owner entry requests a reviewer on pull requests. Only repository rules can require approval or block direct pushes. Review the exact commit before merging.

### BrowserStack student setup

The separate BrowserStack workflow queues branch and tag pushes across the repository. It checks the committed standalone page and phone guide on five real phones, Mac Safari and Windows Chrome, one after the other. The list is in `tests/browserstack.mjs`. Each loads the qualities the tour can pick for it. That is low on iPhones, low and mid on Android, and all three on computers. A device marked `watch` prints a warning instead of failing the check. A quality marked `slow` prints a warning when it runs out of time, and still fails on a page error. Campus checks still verifies that the page matches the source. Pull requests do not start another session.

Before enabling access, confirm the [student offer](https://education.github.com/pack) is active and paid upgrades and overages are off. Only trusted contributors should have push access because branch workflows can read repository secrets. In GitHub Actions settings add the secrets `BROWSERSTACK_USERNAME` and `BROWSERSTACK_ACCESS_KEY`. The workflow sets `BROWSERSTACK_STUDENT_UNTIL` to the first date to stop testing in UTC, one day before the plan ends. Update it when the plan renews. These checks prove that pages load and draw. The log prints frames per second as information only. Each device opens the ready-made campus for the pushed commit, as visitors do. The workflow makes it first when the 3D world changed. The Windows computer has no graphics card, so ignore its speed. Touch is not tested, so try movement changes on a phone by hand.

The [plan API](https://www.browserstack.com/docs/automate/api-reference/selenium/plan) reports capacity, not billing or expiry. Remove the key if the offer ends early. Missing settings, expired access, a different plan or a busy slot fail this check before a session starts. Re-run a missed check after the problem clears. [GitHub queues up to 100 pending runs](https://docs.github.com/en/actions/reference/limits).
