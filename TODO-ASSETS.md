# Assets needed from Growzho

The site is built to lead with real work. Every slot below currently shows an honest
"coming soon" placeholder; search the code for `REPLACE` and `TODO` to find them.

| # | Asset | Where it goes | Notes |
|---|-------|---------------|-------|
| 1 | **Showreel**, 15–30 s | Hero (`index.html`, `REPLACE: showreel.mp4`) | Landscape (4:3 or 16:9) plus a 4:5 crop for phones. Muted, loops cleanly, MP4 + WebM under 6 MB each, plus a poster frame (WebP). Until it exists, one strong client photo works. |
| 2 | **9–12 best photos** across the three sectors | Sectors section, 3 per sector (`REPLACE each .shot-box`) | Education, café/restaurant, lifestyle. For each: client name, year and written permission. One tall image plus two square images per sector. |
| 3 | **Team or behind-the-scenes photo** | About section (`REPLACE: team…`) | Portrait 4:5. |
| 4 | **2–3 real results metrics**, with permission | Hero, under the buttons (`TODO: real metric`) | Format: `+38% reach in 60 days — Herb Infinity`. Never use placeholder numbers. |
| 5 | Client logos (optional) | A small "Worked with" strip | Only with permission. |
| 6 | Instagram handle | Footer (`TODO: add once the real handle is confirmed`) | |
| 7 | Written testimonial permissions | Client words section | Herb Infinity and Bajar Yuvak Mandal: name, handle and quote. |

## How to prepare images
- Export AVIF or WebP, 1600 px on the long edge at most (hero poster: 1600 × 1200).
- Put them in `public/assets/media/`.
- Always set `width` and `height` on the `<img>`/`<video>` tags (prevents layout shift).
- Use `loading="lazy" decoding="async"` on everything below the hero.
- Write real `alt` text describing the shot, e.g. "Iced latte being poured, menu shoot for Café X".
- Captions use the format `Menu shoot — Café X, 2026`.
