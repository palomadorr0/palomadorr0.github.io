# PHOTOS.md — adding photos to the site (for the team)

The site has 8 photo slots. A slot stays **invisible** until it is completely filled in
`assets/img/photos/photos.json` and its file exists, so you can add photos one at a time.
Claude never searches, downloads or adds images (CLAUDE.md §6): only the team adds them.

| slot | where it appears | shape |
|---|---|---|
| `hero` | behind the main title, under a dark gradient | wide, 3:1 |
| `event-E02` | Kavanaugh–Ford hearing: Events section card + header of its Profiles card | 4:3 |
| `event-E08` | FIFA World Cup 2018: same places | 4:3 |
| `event-E12` | Red Dead Redemption 2: same places | 4:3 |
| `section-content` | banner under the "Content" title (slow parallax) | wide, 3:1 |
| `section-topics` | banner under the "Topics" title | wide, 3:1 |
| `section-attention` | banner under the "Attention" title | wide, 3:1 |
| `section-creators` | banner under the "Creators" title | wide, 3:1 |

Images are cropped to fit (`object-fit: cover`), so keep the subject near the centre.
When an event has a photo, it replaces that event's line illustration in the Events section.

## 1. Find a free image

Search these sites and check the licence on the image's own page:

- **Wikimedia Commons**: commons.wikimedia.org (the licence is under "Licensing")
- **Openverse**: openverse.org (filter on "Use commercially" / "Modify or adapt")
- **Unsplash**: unsplash.com (Unsplash licence)
- **Pexels**: pexels.com (Pexels licence)

Allowed licences: **public domain, CC0, CC BY, CC BY-SA, Unsplash licence, Pexels licence**.
Not allowed: CC BY-NC, CC BY-ND, "all rights reserved", "editorial use only", unknown licence.

Good subjects: generic scenes (a courthouse or Capitol building, an empty stadium, a football
on grass, a desert landscape, a horse, a newsroom desk), never a specific copyrighted work.

## 2. What to avoid

- **Logos and brand marks**: FIFA, World Cup emblem, YouTube, Rockstar Games, team crests.
- **Game art**: cover art, screenshots or trailers of Red Dead Redemption 2 or any game.
- **Press photos**: agency pictures (AP, Reuters, Getty, AFP...), even if they are found on Wikipedia
  articles under "fair use".
- **Screenshots of YouTube videos** or of TV broadcasts.
- **Photos of real, identifiable people** (the hearing's participants, players, creators):
  CLAUDE.md §6 still forbids them. Prefer places and objects.

## 3. Prepare the file

- Format: **JPG or WebP**. Width: about **1600 px**. Size: **under 400 KB**
  (the audit fails above 500 KB).
- Wide slots: crop to about 3:1 (e.g. 1600 × 533). Event slots: about 4:3 (e.g. 1600 × 1200).
- Keep the original as `<name>.orig.jpg` (ignored by git, `.gitignore`) and publish a resized copy.
- On a Mac: `sips -Z 1600 original.jpg --out hero.jpg`, then if it is still too big:
  `sips -s formatOptions 70 hero.jpg --out hero.jpg`. Or use squoosh.app in the browser.
- File name: the slot name, lowercase, no spaces: `hero.jpg`, `event-e08.webp`,
  `section-topics.jpg`. Only letters, digits, `-`, `_` and `.`.
- Put the file in `assets/img/photos/`.

## 4. Fill photos.json

Open `assets/img/photos/photos.json` and fill **all six fields** of the slot:

```json
{
  "slot": "event-E08",
  "file": "event-e08.jpg",
  "alt": "A football on the grass of an empty stadium at dusk",
  "author": "Jane Doe",
  "licence": "CC BY-SA 4.0",
  "source_url": "https://commons.wikimedia.org/wiki/File:..."
}
```

- `file`: only the file name (no folder).
- `alt`: what the image shows, for screen readers (one short sentence, no "image of").
- `author`: as written on the source page.
- `licence`: one of `Public domain` (an explanation in brackets is fine), `CC0`, `CC BY 4.0`, `CC BY-SA 4.0` (other version numbers are fine),
  `Unsplash licence`, `Pexels licence`.
- `source_url`: the page of the image (not the direct file link).
- `focus` (optional): which part of the photo stays visible when it is cropped to fit, as a CSS
  `object-position`, e.g. `"50% 20%"` (centre, near the top: keeps a face). Default: the centre.

Do not rename or delete slots. Leave a slot's fields as `""` to keep it hidden. A slot with an
empty field or a placeholder ("À COPIER…") is not shown; `tools/audit.py` lists it as a NOTE.
The credit line ("Photo: author, licence, source") is added under the image and in the
footer's "Photo credits" list automatically.

## 5. Test locally

1. In the repository folder: `python3 -m http.server 8000`, then open http://localhost:8000
   (opening index.html directly as a file does not load the photos).
2. Check that the photo appears, is well cropped on a phone width (browser dev tools, 390 px),
   and that its credit line and the footer credit are right.
3. Run `python3 tools/audit.py`: it checks every filled slot (file exists, under 500 KB, alt,
   author, allowed licence, source_url). Run `python3 tools/check_numbers.py` too. Both must pass
   before you commit.
