# Editing the Reshu Art Lobby website

Open **https://alwaysnandan.github.io/reshuartlobby/edit/** and save it as a bookmark. You see your real website. Click anything to change it.

## The first time

1. Type your name and paste your access key (see *Access keys* below).
2. Press **Start editing**. On your own computer you stay signed in.

Want to look around first? Press **Just try it out, without a key**. Nothing you do there changes the website.

## Everyday changes

| I want to… | Do this |
|---|---|
| Change words, prices or dates | Click them and type. |
| Make words bold, coloured, bigger, centred, a list or a link | Select them, then use the bar at the top. |
| Change a photo or a button | Click it. |
| Add photos to a gallery | Click the gallery, then **+ Add photos**. You can pick many at once. |
| Add another price, card, fact or bullet | Click the list, then **+ Add…** at its end. |
| Move, copy, restyle or delete a section | Click inside it. Its buttons appear at the top left. **Style** changes the background and spacing. |
| Add a section | Click a section, then **+ Add a section here** below it. |
| Add a page | **+ New page** at the top left. |
| Rename, delete or move a page in the menu | The **⋯** next to the page's name. |
| Change the menu, phone, email, footer or the strip at the top | **On every page**, at the bottom left. |

## Put it on the website

Press **Publish**. Visitors see the change after a minute or two, and the editor tells you when it is live.
Until then only you see your changes. They are kept on your computer, so you can close the page and carry on later.

## Made a mistake?

- Press **Undo**.
- Already published? Open **⋯ → History**, press **Open** next to an earlier version, look at it, then press **Publish**.

## Access keys (for the owner of the website)

A key works like a house key: whoever has it can change this website. Give each person their own.

1. On the sign-in page open **I don't have an access key** and follow the link to GitHub. Sign in as **alwaysnandan**. The name, a one-year limit and the permission are already filled in.
2. Under **Repository access** choose **Only select repositories** and pick **reshuartlobby**.
3. Press **Generate token**, copy the key and paste it on the sign-in page. For another person, send it to them privately.

To take someone's key away, or if a key is lost: GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Delete**.
A key stops working after a year. Make a new one the same way.

---

## For developers

```text
content/site.yml        menu, footer, contact details
content/pages/*.yml     one file per page (hero + sections)
content/redirects.yml   addresses of the previous website and the pages they lead to
uploads/                photos
assets/                 style.css, site.js (look and behaviour)
editor/                 the editor, published at /edit/
  editor.js               screens, editing, publishing
  text.js                 styled text <-> Markdown
  content.js              section types and starting points
  github.js               reads and saves files through the GitHub API
scripts/render.js       content -> HTML, shared by the build and the editor
scripts/build.js        writes dist/
```

`npm run dev` builds and serves the site on http://localhost:5057 (editor at `/edit/`, use practice mode). `npm test` checks the text conversion and that every page builds.

- There is no server. The editor calls the GitHub API from the browser with the editor's fine-grained token (Contents: read and write, this repository only). The token is kept in that browser's storage. All sites under `alwaysnandan.github.io` share that storage, so do not host untrusted pages there.
- One publish is one commit. GitHub Actions then builds and deploys; `version.json` tells the editor which commit is live.
- If two people changed the same page, the editor asks which one to keep. Changes to different pages are combined.
- To add a section type: add it to `L` in `render.js` and to `SECTIONS`, `SECTION_NAMES`, `LIST_OF` and `NEW_ITEM` in `content.js`.
