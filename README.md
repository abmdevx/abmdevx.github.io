# Hadith Daily + Waqt

A small website for daily remembrance and a day plan built around the five prayers. It runs on GitHub Pages and has no build step.

## What's inside

**Waqt** is a day planner organised around salah instead of clock hours.
- The day is split into Fajr, Dhuhr, Asr, Maghrib and Isha blocks. The current block is highlighted, with a countdown to the next prayer.
- Add tasks to each block, tick them off, and time them with a Start/Stop timer.
- Write a daily niyyah (intention).
- Prayer times come from the [Aladhan API](https://aladhan.com/prayer-times-api). Change the city, country, calculation method and Asr school in the settings.
- Export and Import buttons let you back up your planner or move it to another device.

**Hadith Daily** is the original part of the site.
- Today's hadith, dua and Arabic word, with Urdu translations.
- Browse hadith and duas, and save favorites.
- Flashcards with spaced repetition (Leitner boxes).
- Data from [UmmahAPI](https://ummahapi.com).

## Where your data is stored

Everything is saved in your browser's localStorage, on your device only. Nothing is sent to a server.

- Clearing your browser data deletes your planner.
- Use **Waqt → Backup → Export** now and then to keep a copy.
- Use **Import** to restore a backup or move your planner to another device.

## Project structure

```
index.html            page shell and navigation
style.css             all styles
sw.js                 service worker (offline support)
manifest.webmanifest  installable web app settings
icon.svg              app icon
js/main.js            routing and button clicks
js/waqt.js            Waqt planner: prayer times, tasks, timers, backup
js/api.js             UmmahAPI requests and offline fallbacks
js/views.js           Hadith, Duas, Words and Review pages
js/features.js        favorites, flashcards, copy, share image
js/utils.js           shared helpers
```

## Run locally

Opening `index.html` directly won't work, because the app uses ES modules. Serve the folder instead:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

Push to the `main` branch of your `<username>.github.io` repository. GitHub Pages serves the files as they are.

## Notes

- Prayer times depend on the calculation method you choose. Check them against your local masjid.
- This site is for reflection and learning. Verify rulings with qualified scholars.