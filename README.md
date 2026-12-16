# When the world happens, does YouTube notice?

A static data-story website for the EPFL CS-401 Applied Data Analysis project.
Using the [YouNiverse dataset](https://zenodo.org/records/4650046), it looks at
how three real-world events from 2018 show up on YouTube:

- the Kavanaugh–Ford hearing (politics),
- the FIFA World Cup 2018 (sport),
- the release of Red Dead Redemption 2 (gaming).

The site is plain HTML, CSS and JavaScript: no framework, no build step, no npm.
D3 7.9.2, Scrollama 3.2.0 and GSAP 3.15.1 are loaded from the jsDelivr CDN (exact pinned versions).

## Structure

```
index.html        the page (one <section> per part of the story)
css/style.css     all styles; colors and fonts are CSS variables in :root
js/main.js        JavaScript entry point (ES module)
data/             data files for the charts (to come)
assets/img/       images (to come)
.nojekyll         tells GitHub Pages to serve files as-is
```

## Preview locally

The page loads an ES module, so it has to be served over HTTP; opening
`index.html` directly from disk won't work. From the repo root, run:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000> in your browser.

## Deployment

The site is a GitHub Pages user site. GitHub Pages serves the `main` branch
as-is at <https://palomadorr0.github.io>, so any push to `main` updates the site.
