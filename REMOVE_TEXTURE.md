# REMOVE_TEXTURE.md — how to remove the "fun texture" layer

The film grain, the drifting glow blobs, the sticker look of eyebrows / event chips / buttons and
the card tilt all live in two files only: `css/texture.css` and `js/texture.js`.
Nothing else in the site uses them.

## To remove it

In `index.html`, delete (or comment out) these lines in the `<head>`:

```html
  <!-- FUN TEXTURE: delete or comment these 2 lines to remove -->
  <link rel="stylesheet" href="css/texture.css?v=...">
  <script type="module" src="js/texture.js?v=..."></script>
```

(the `?v=...` part changes with each version; delete the whole two lines.)

Optionally delete the files `css/texture.css` and `js/texture.js`.
Then run `python3 tools/check_numbers.py --ada ../../final` and `python3 tools/audit.py`.

## To put it back

Re-add the two lines just before `</head>`, after the `js/main.js` script.
