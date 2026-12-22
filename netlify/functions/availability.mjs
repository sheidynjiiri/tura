// GET /api/availability: which nights are booked in each cabin.
//
// Each cabin has its own Google Calendar. Its "Secret address in iCal format"
// is kept in a Netlify environment variable named after the cabin, for example
// CALENDAR_SAGANA_BASIC_1 or CALENDAR_NARO_MORU_PREMIUM_1.
//
// The response holds dates only, never event titles or guest names:
// { "Sagana": { "Basic": [["2027-02-05"], []], "Premium": [[]] } }
// A cabin type is left out if it has no calendars or one can't be read, so the
// page never shows dates as free when it doesn't know.

const PLACES = { SAGANA: 'Sagana', NARO_MORU: 'Naro Moru' };
const CABINS = { BASIC: 'Basic', PREMIUM: 'Premium' };
const VARIABLE = /^CALENDAR_(SAGANA|NARO_MORU)_(BASIC|PREMIUM)_\d+$/;

const DAY = 86400000;
const NAIROBI_OFFSET = 3 * 3600000;
const DAYS_AHEAD = 550;

const toISO = (ms) => new Date(ms).toISOString().slice(0, 10);

// The calendar day in Nairobi, as UTC midnight, for an iCal date or date-time.
function toDay(value) {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(value);
  if (!match) return NaN;
  const [, year, month, day, hour, minute, second, utc] = match;
  if (!utc) return Date.UTC(year, month - 1, day);
  const local = Date.UTC(year, month - 1, day, hour, minute, second) + NAIROBI_OFFSET;
  return Math.floor(local / DAY) * DAY;
}

// Every day an event covers is a booked night. The end is exclusive: iCal ends
// all-day events on the following day, and a timed event ends on check-out day.
export function bookedNights(ics, from, to) {
  if (!ics.trimStart().startsWith('BEGIN:VCALENDAR')) throw new Error('not an iCal feed');
  const nights = new Set();
  const lines = ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  let event = null;
  let nested = 0; // reminders inside an event have their own properties
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { event = {}; nested = 0; continue; }
    if (!event) continue;
    if (line === 'END:VEVENT') {
      const start = toDay(event.DTSTART ?? '');
      const allDay = /^\d{8}$/.test(event.DTSTART ?? '');
      const end = event.DTEND ? toDay(event.DTEND) : start + (allDay ? DAY : 0);
      if (event.STATUS !== 'CANCELLED') {
        for (let night = Math.max(start, from); night < Math.min(end, to); night += DAY) {
          nights.add(toISO(night));
        }
      }
      event = null;
      continue;
    }
    if (line.startsWith('BEGIN:')) { nested++; continue; }
    if (line.startsWith('END:')) { nested--; continue; }
    if (nested) continue;
    const colon = line.indexOf(':');
    const name = line.slice(0, colon).split(';')[0];
    if (['DTSTART', 'DTEND', 'STATUS'].includes(name)) event[name] = line.slice(colon + 1).trim();
  }
  return [...nights].sort();
}

async function readCalendar(url, from, to) {
  const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return bookedNights(await response.text(), from, to);
}

export default async () => {
  const from = Math.floor((Date.now() + NAIROBI_OFFSET) / DAY) * DAY;
  const to = from + DAYS_AHEAD * DAY;
  const result = {};
  const unreadable = [];

  await Promise.all(Object.entries(process.env).map(async ([name, url]) => {
    const match = VARIABLE.exec(name);
    if (!match || !url) return;
    const place = PLACES[match[1]];
    const cabin = CABINS[match[2]];
    try {
      const nights = await readCalendar(url.trim(), from, to);
      ((result[place] ??= {})[cabin] ??= []).push(nights);
    } catch (error) {
      // Log the variable name only: the address itself is a secret.
      console.error(`Could not read ${name}: ${error.name}`);
      unreadable.push([place, cabin]);
    }
  }));
  for (const [place, cabin] of unreadable) {
    if (result[place]) delete result[place][cabin];
  }

  return Response.json(result, {
    headers: {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Netlify-CDN-Cache-Control': unreadable.length ? 'no-store' : 'public, max-age=60'
    }
  });
};

export const config = { path: '/api/availability', method: 'GET' };
