# Tũra Cabins website

Static site for Tũra Cabins: plain HTML, CSS and a little JavaScript. No build step.

## Pages

| Path | File |
| --- | --- |
| `/` | `index.html` (guests: cabins, places, FAQ, waitlist) |
| `/book/` | `book/index.html` (guests request dates and see an estimated total) |
| `/book/sent/` | `book/sent/index.html` (shown after a date request is sent) |
| `/host/` | `host/index.html` (landowner partnership) |
| `/rest/` | `rest/index.html` (Tũra Rest: rest units for Airbnb hosts, resorts and lodges) |
| `/thanks/` | `thanks/index.html` (shown after a form is sent) |
| 404 | `404.html` |

Styles live in `assets/css/styles.css`, scripts in `assets/js/main.js` (the request page has its own in `book/`), images in `assets/img/`.
The illustrations in `assets/img/*.svg` are placeholders: swap them for real photos (same filenames, or update the `src` in the HTML).

## Editing

Open the HTML file, change the text, commit and push to `main`. Netlify redeploys automatically.

To preview locally:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Forms

The date request form (`/book/`, form name `date-request`), the waitlist form (home page), the landowner form (`/host/`) and the Tũra Rest partner form (`/rest/`, form name `rest-partner`) use [Netlify Forms](https://docs.netlify.com/forms/setup/).
Submissions appear in the Netlify dashboard under **Forms**, where you can also set up email notifications.

## Date requests

Nightly rates, the midweek discount, the two-night minimum and the earliest check-in for each place are set at the top of `book/booking.js`.
The rates also appear in the cabin cards in `index.html`, so change both together.
A cabin with no opening date at a place can't be requested there. When one opens, also update the cabin and place cards and the FAQ in `index.html`.
Requests don't hold dates or take payment: confirm each one with the guest by email.

The midweek discount is off for now. To bring it back, set `MIDWEEK_DISCOUNT` in `book/booking.js` (0.3 is 30% off) and mention it in the notes under the cabin cards in `index.html` and under the total in `book/index.html`.

## Availability

The request page shows which nights are booked, read from one private Google Calendar per cabin by `netlify/functions/availability.mjs`. Guests see dates only, never event titles.

To add a cabin:

1. In Google Calendar on a computer, create a calendar for it, such as "Sagana Premium 1".
2. Open that calendar's settings, find **Integrate calendar**, and copy the **Secret address in iCal format**. Don't share it: anyone with it can read the calendar.
3. In Netlify, add an environment variable with that address as a secret value, then redeploy. Name it after the place, cabin and number:
   `CALENDAR_SAGANA_PREMIUM_1`, `CALENDAR_NARO_MORU_BASIC_1`, `CALENDAR_NARO_MORU_BASIC_2` and so on.

Add every cabin of a type before relying on it, because a type counts as full when all of its calendars are booked.
If a type has no calendar, or one can't be read, the page hides the calendar and guests can still send requests.

To block dates, add an all-day event covering **the nights only, not the check-out day**: a Friday to Sunday stay is an event on Friday and Saturday.
Repeating events only block their first date, so add each block separately.

## Deploying

`netlify.toml` tells Netlify to publish the repo root as-is. Link the Netlify site to this GitHub repo and every push to `main` goes live.
