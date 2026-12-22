// Date request form on /book/: checks the dates against the opening dates and
// booked nights, and shows an estimated total.
(function () {
  // Change prices (KES per night) and opening dates (earliest check-in) here.
  // A cabin that isn't listed at a place can't be requested there.
  var CABINS = {
    'Sagana': {
      Premium: { rate: 25000, opens: '2027-02-01' }
    },
    'Naro Moru': {
      Basic: { rate: 14000, opens: '2027-12-01' },
      Premium: { rate: 18000, opens: '2027-12-01' }
    }
  };
  var MIN_NIGHTS = 2;
  var MIDWEEK_DISCOUNT = 0; // 0.3 is 30% off; 0 turns it off
  var MIDWEEK_DAYS = [1, 2, 3, 4]; // nights of Monday to Thursday

  var form = document.querySelector('[data-booking]');
  if (!form) return;

  var DAY = 86400000;
  var field = function (name) { return form.elements[name]; };
  var find = function (selector) { return document.querySelector(selector); };
  var cabin = field('cabin');
  var place = field('place');
  var checkIn = field('check-in');
  var checkOut = field('check-out');
  var guests = field('guests');

  var booked = {}; // booked nights for each cabin, from /api/availability
  var shownMonth = null; // first day of the month on the calendar

  // Dates are handled in UTC so the visitor's time zone can't shift a night.
  function parse(iso) { return Date.parse(iso + 'T00:00:00Z'); }
  function toISO(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function formatDate(ms) {
    return new Date(ms).toLocaleDateString('en-GB', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
    });
  }
  function money(amount) { return 'KES ' + amount.toLocaleString('en-US'); }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  function earliestCheckIn() {
    var nairobiToday = toISO(Date.now() + 3 * 3600000);
    var tomorrow = parse(nairobiToday) + DAY;
    return Math.max(tomorrow, parse(CABINS[place.value][cabin.value].opens));
  }

  function addLine(list, label, amount) {
    var row = document.createElement('div');
    var dt = document.createElement('dt');
    var dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = money(amount);
    row.append(dt, dd);
    list.append(row);
  }

  // Only offer the cabins that are open at the chosen place.
  function updateCabins() {
    var open = CABINS[place.value];
    Array.prototype.forEach.call(cabin.options, function (option) {
      option.disabled = !open[option.value];
      option.textContent = 'The ' + option.value + (option.disabled ? ' (not at ' + place.value + ' yet)' : '');
    });
    if (!open[cabin.value]) cabin.value = Object.keys(open)[0];
  }

  // One list of booked nights per cabin of this type, or null if we don't know.
  function calendarsFor(type) {
    return (booked[place.value] && booked[place.value][type]) || null;
  }

  // True if every cabin of this type is taken for at least one of the nights.
  // A guest stays in one cabin, so the nights can't be split between two.
  function isFull(type, start, end) {
    var cabins = calendarsFor(type);
    return !!cabins && cabins.every(function (nights) {
      return nights.some(function (night) { return parse(night) >= start && parse(night) < end; });
    });
  }

  function fullMessage(start, end) {
    var other = Object.keys(CABINS[place.value]).filter(function (type) {
      return type !== cabin.value && start >= parse(CABINS[place.value][type].opens)
        && calendarsFor(type) && !isFull(type, start, end);
    })[0];
    return 'The ' + cabin.value + ' at ' + place.value + ' is already booked for some of these nights. '
      + (other ? 'The ' + other + ' is free, or try other dates.' : 'Please try other dates.');
  }

  function choosingCheckOut() { return !!checkIn.value && !checkOut.value; }

  function chooseDay(iso) {
    if (choosingCheckOut() && iso > checkIn.value) {
      checkOut.value = iso;
    } else {
      checkIn.value = iso;
      checkOut.value = '';
    }
    update();
    var button = find('[data-day="' + iso + '"]');
    if (button) button.focus();
  }

  function drawCalendar(earliest) {
    var known = !!calendarsFor(cabin.value);
    find('[data-calendar]').hidden = !known;
    if (!known) return;

    var firstMonth = parse(toISO(earliest).slice(0, 8) + '01');
    if (shownMonth === null || shownMonth < firstMonth) shownMonth = firstMonth;
    var month = new Date(shownMonth);
    var next = Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1);
    find('[data-month]').textContent = month.toLocaleDateString('en-GB', {
      month: 'long', year: 'numeric', timeZone: 'UTC'
    });
    find('[data-previous]').disabled = shownMonth <= firstMonth;

    var days = find('[data-days]');
    days.textContent = '';
    for (var day = shownMonth; day < next; day += DAY) {
      var iso = toISO(day);
      var full = isFull(cabin.value, day, day + DAY);
      // Guests can check out on a day when the next night is booked.
      var canCheckOut = choosingCheckOut() && iso > checkIn.value;
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = new Date(day).getUTCDate();
      button.setAttribute('data-day', iso);
      button.setAttribute('aria-label', formatDate(day) + (full ? ', booked' : ''));
      button.disabled = day < earliest || (full && !canCheckOut);
      if (full) button.classList.add('is-full');
      if (iso === checkIn.value || iso === checkOut.value) {
        button.classList.add('is-chosen');
        button.setAttribute('aria-pressed', 'true');
      } else if (checkIn.value && checkOut.value && iso > checkIn.value && iso < checkOut.value) {
        button.classList.add('is-between');
      }
      if (day === shownMonth) button.style.gridColumnStart = (month.getUTCDay() + 6) % 7 + 1;
      days.append(button);
    }
  }

  function changeMonth(step) {
    var month = new Date(shownMonth);
    shownMonth = Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + step, 1);
    update();
  }

  function update() {
    updateCabins();
    var earliest = earliestCheckIn();
    var start = parse(checkIn.value);
    var end = parse(checkOut.value);
    var startOk = start >= earliest;
    var full = startOk && end > start && isFull(cabin.value, start, end);
    var minEnd = (startOk ? start : earliest) + MIN_NIGHTS * DAY;

    checkIn.min = toISO(earliest);
    checkOut.min = toISO(minEnd);
    checkIn.setCustomValidity(checkIn.value && !startOk
      ? 'The earliest check-in at ' + place.value + ' is ' + formatDate(earliest) + '.'
      : full ? fullMessage(start, end) : '');
    checkOut.setCustomValidity(checkOut.value && end < minEnd
      ? 'Stays are at least two nights, so check-out is ' + formatDate(minEnd) + ' or later.' : '');
    guests.setCustomValidity(cabin.value === 'Basic' && guests.value === 'More than 2'
      ? 'The Basic sleeps 2. Choose the Premium and tell us how many you are in the note.' : '');

    find('[data-hint]').textContent = checkIn.validationMessage && checkIn.value ? checkIn.validationMessage
      : checkOut.validationMessage && checkOut.value ? checkOut.validationMessage
      : 'Two-night minimum. ' + place.value + ' takes requests from ' + formatDate(earliest) + '.';

    drawCalendar(earliest);

    var ready = startOk && end >= minEnd && !full;
    find('[data-empty]').hidden = ready;
    find('[data-quote]').hidden = !ready;
    find('[data-field-nights]').value = '';
    find('[data-field-total]').value = '';
    if (!ready) return;

    var nights = Math.round((end - start) / DAY);
    var midweek = 0;
    for (var night = start; night < end; night += DAY) {
      if (MIDWEEK_DISCOUNT && MIDWEEK_DAYS.indexOf(new Date(night).getUTCDay()) !== -1) midweek++;
    }
    var rate = CABINS[place.value][cabin.value].rate;
    var midweekRate = Math.round(rate * (1 - MIDWEEK_DISCOUNT));
    var weekend = nights - midweek;
    var total = weekend * rate + midweek * midweekRate;

    find('[data-stay]').textContent = 'The ' + cabin.value + ', ' + place.value + '. '
      + formatDate(start) + ' to ' + formatDate(end) + '.';
    var lines = find('[data-lines]');
    lines.textContent = '';
    if (weekend) addLine(lines, plural(weekend, MIDWEEK_DISCOUNT ? 'weekend night' : 'night') + ' at ' + money(rate), weekend * rate);
    if (midweek) addLine(lines, plural(midweek, 'midweek night') + ' at ' + money(midweekRate), midweek * midweekRate);
    find('[data-total]').textContent = money(total);
    find('[data-field-nights]').value = nights;
    find('[data-field-total]').value = money(total);
  }

  var requested = new URLSearchParams(location.search).get('cabin');
  if (requested === 'Basic' || requested === 'Premium') {
    if (!CABINS[place.value][requested]) {
      place.value = Object.keys(CABINS).filter(function (name) { return CABINS[name][requested]; })[0];
    }
    updateCabins();
    cabin.value = requested;
  }

  // Keep the calendar on the chosen check-in month.
  form.addEventListener('change', function (event) {
    if ([checkIn, place, cabin].indexOf(event.target) !== -1) {
      shownMonth = checkIn.value ? parse(checkIn.value.slice(0, 8) + '01') : null;
    }
    update();
  });
  form.addEventListener('input', update);
  find('[data-previous]').addEventListener('click', function () { changeMonth(-1); });
  find('[data-next]').addEventListener('click', function () { changeMonth(1); });
  find('[data-days]').addEventListener('click', function (event) {
    var day = event.target.getAttribute('data-day');
    if (day) chooseDay(day);
  });
  window.addEventListener('pageshow', update); // the browser may restore old values
  update();

  // Without this the form still works, and Tũra checks the dates by hand.
  fetch('/api/availability')
    .then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })
    .then(function (data) { booked = data; update(); })
    .catch(function () {});
})();
