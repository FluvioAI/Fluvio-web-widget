# Fluvio Web Widget

The button on a client's website that lets visitors talk or type to their FluvioAI agent. There is one widget.

**To put it on a website:** copy the code from the FluvioAI dashboard, under Inbound > Web Widget > Install code. The look and the wording are chosen on that page too, and the website follows when they are saved.

| File | What it is |
|------|------------|
| `fluvio-universal-widget-v2.js` | The file that websites load. **Never rename, move or delete it:** client websites have its address in their code. |
| `fluvio-orb-widget.js` | The widget's design. The file above loads it, and the dashboard's live demo runs it. |
| `orb-widget-demo.html` | The live demo on the dashboard's Web Widget page |
| `*-tests.html` | Tests, see `CLAUDE.md` |

Whatever is pushed to `main` is on client websites within about 10 minutes (GitHub Pages). There is no build step.

The first version and the button and iframe widgets were removed on 2027-01-01. They are still in this repository's history.
