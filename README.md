<h1 align="center">Saveetha Campus Tour</h1>
<p align="center"><strong>Get to know Saveetha Engineering College before your first day.</strong><br>
Thandalam, Chennai · Interactive 3D walkthrough · Desktop and mobile</p>

<p align="center">
  <a href="https://campus.visalan.me/"><strong>Launch the tour ↗</strong></a> &nbsp; · &nbsp;
  <a href="https://campus.visalan.me/?focus=entrance&amp;mode=walk">Start at the entrance</a> &nbsp; · &nbsp;
  <a href="CONTRIBUTING.md">Help build the campus</a>
</p>

<a href="https://campus.visalan.me/?focus=block&amp;intro=0&amp;cam=432.2,79,-245.26,270.79,9,-265.7"><img width="100%" src="https://github.com/user-attachments/assets/55a7bb61-fb06-40d0-a95d-e1d416735340" alt="Aerial view of the 3D Engineering College model with its curved glass front, orange walls and rooftop solar panels"></a>

## From the front gate to your first class

Which building is Engineering? What does the entrance look like from the road? Where do students meet for lunch?

Our goal is to make those questions easier to answer before you arrive. Start above the campus, spot the curved glass front of Saveetha Engineering College, then drop to eye level and walk through the doors. The tour runs in your browser with no app or account required.

**Try a first-day walkthrough.** Start on [Palm Avenue](https://campus.visalan.me/?focus=drive&mode=walk), follow the road toward the college and step into the lobby. Use **Explore grounds** to jump to a [classroom](https://campus.visalan.me/?focus=classroom), the [computer lab](https://campus.visalan.me/?focus=lab) or the [garden courtyard](https://campus.visalan.me/?focus=greyCourt).

## Two landmarks worth knowing

<table>
<tr>
<td width="50%" valign="top">
<a href="https://campus.visalan.me/?focus=secFood&amp;mode=walk&amp;at=229.01,-353.33,247.03,2.15,-332.53"><img width="100%" src="https://github.com/user-attachments/assets/346dc0b8-68e9-4df0-bf36-33ff6ab3946e" alt="Rows of dining tables beneath the fabric canopy of the Engineering Canteen model"></a>
<br><strong>Engineering Canteen</strong>
<p>Look for the white canopy at the end of the stone bench walk. Step beneath it to see the dining area from a student's perspective.</p>
<a href="https://campus.visalan.me/?focus=secFood&amp;mode=walk">Walk into the canteen →</a>
</td>
<td width="50%" valign="top">
<a href="https://campus.visalan.me/?focus=ring&amp;intro=0&amp;cam=22,53,197,3,10,41"><img width="100%" src="https://github.com/user-attachments/assets/5ecdb435-d556-4aed-8ceb-e89ed48ce495" alt="SIMATS University model seen above the fountain, with its curved white lattice facade and tower"></a>
<br><strong>SIMATS University</strong>
<p>The white lattice wraps around a central courtyard. Orbit the building to see how its C shape differs from the glass front of Engineering.</p>
<a href="https://campus.visalan.me/?focus=ring&amp;intro=0">Fly over SIMATS →</a>
</td>
</tr>
</table>

## Help us get the details right

All three images show the 3D model. We’re building the Engineering campus first. Room positions, distances and some routes are still estimates. Use campus signs for directions on site.

We used [Logesh-Pro's exterior model](https://github.com/Logesh-Pro/Saveetha-Engineering-College-3D-Model) as a reference for the shape of the Engineering College building.

One question students can help answer is **how do you reach the first-floor gallery from the garden courtyard?** We can see both places in reference footage. We still need to verify the turns and landings between them. For now, select **First-floor gallery** to visit it directly.

### Share a photo or report a mismatch

Select **Help us improve this place** in the [tour](https://campus.visalan.me/?report=1). Where the submission service is enabled, the form creates a public GitHub issue without requiring a student account. Use **Add my name** for optional public credit. Choose **Post from my GitHub account** to post as yourself and attach images on GitHub. You can also [open the GitHub form](https://github.com/Visalan-H/saveetha-campus-tour/issues/new?template=visual-report.yml). Describe the difference. Select **Include view** to attach the current tour image and **Add photos** to share a matching campus view. The [phone guide](https://campus.visalan.me/?walk=1) can help you capture a view. No claim or code required.

**Attachments are public.** Share only permitted, anonymized copies. [Check what to remove before uploading](CONTRIBUTING.md#photo-and-evidence-standard).

### Contribute code

Only changes to [3D world code](CONTRIBUTING.md#contribute-code) require a claim. For those changes, [search for similar issues](https://github.com/Visalan-H/saveetha-campus-tour/issues) first. Use the matching issue or open one if none exists. [Claim it](CONTRIBUTING.md#reserve-one-task) and start once you are the sole assignee. You can report a mismatch and fix it yourself. Submit a pull request with tests and matching before and after views for visual changes.

## Contributors

<a href="https://github.com/Visalan-H/saveetha-campus-tour/graphs/contributors"><img width="100%" src="https://raw.githubusercontent.com/Visalan-H/saveetha-campus-tour/contributors-banner/contributors.gif" alt="Glowing 3D cards with the name of everyone who has contributed code, in front of the campus model"></a>

Your card joins the banner on its own after your first pull request is merged. It shows your public GitHub name and your initials.

Want your profile photo on it? Open a pull request from your own account that adds your GitHub username to [photo-opt-in.json](tools/contributors/photo-opt-in.json). Add only yourself. To take the photo off again, remove your username or ask in an issue. The banner redraws within minutes of either change reaching `main`.

## Controls

| Action | Desktop | Phone |
| --- | --- | --- |
| Orbit and zoom | Drag and scroll | Drag and pinch |
| Pan | Right-drag or Shift-drag | Slide two fingers |
| Go to ground level | Select **Walk here** or **Walk to entrance** | Tap the same button |
| Move and look | WASD or arrows to move, mouse to look | Drag on the left to move and on the right to look |
| Run, jump or roll | Hold Shift to run, Space to jump, C or Ctrl to roll | Tap **Jump** or **Roll** |
| Switch 3rd / 1st person | Walks start in 3rd person. Press V or select an icon at the top | Tap **View** |
| Return to the sky | Select **Aerial view** | Tap **Aerial view** |

## Run it offline

[Download the standalone tour](https://raw.githubusercontent.com/Visalan-H/saveetha-campus-tour/main/index.html), save it as `index.html` and open it in a WebGL 2 browser such as Chrome or Edge. The scene and controls work offline. The browser draws its own textures from code. For the photographed grass, bark and sky, save [surface-photos.js](https://raw.githubusercontent.com/Visalan-H/saveetha-campus-tour/main/surface-photos.js) in the same folder. [Its sources](tools/surface-photos.md) are all CC0. For the canteen voices and kitchen sounds, save [canteen-audio.js](https://raw.githubusercontent.com/Visalan-H/saveetha-campus-tour/main/canteen-audio.js) there too.

The canteen voices were made with the Piper Tamil Rasa [male](https://huggingface.co/tinisoft/piper-ta_IN-rasa_male-medium) and [female](https://huggingface.co/tinisoft/piper-ta_IN-rasa_female-medium) models by tinisoft, trained on [AI4Bharat Rasa](https://huggingface.co/datasets/ai4bharat/Rasa), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The kitchen sounds are CC0 recordings from [BigSoundBank](https://bigsoundbank.com).

<details>
<summary><strong>Build and test the project</strong></summary>

The project uses vanilla JavaScript, Three.js and esbuild. With Git, Node.js 22 and npm installed, run these commands from your projects folder.

```sh
git clone https://github.com/Visalan-H/saveetha-campus-tour.git
cd saveetha-campus-tour
npm ci
npm run build
npm test
npm run smoke
```

Open the rebuilt `index.html`. The smoke tests use Chrome or Edge. Set `CHROME` to the browser executable if needed. Set `SMOKE_PART` to `aerial`, `walk` or `flow` to run one part. A simulated mobile viewport cannot establish performance on a real phone. Each push to this repository also opens the tour on [real phones](CONTRIBUTING.md#browserstack-student-setup). That check covers loading, not speed or touch.

Read the [contributor guide](CONTRIBUTING.md) and [module map](AGENTS.md) before editing.

</details>

<details>
<summary><strong>Compare the model with authorized local references</strong></summary>

Open the repository's `index.html` from disk and press **R**. Select **Pick a spot in 3D** to match a surface to nearby references. **Compare model revisions** shows earlier views when the comparison files are available. These tools require your own authorized `local-references/` folder. The tour itself needs no archive.

The photo guide accepts an optional local pack. Notes and imported pictures stay in that browser. Export your notes and remove pictures after using a shared device.

</details>

## License

The code is under the [MIT License](LICENSE). Photos and other media in issues stay with the people who shared them. Three.js ships under its own MIT notice inside the built page.
