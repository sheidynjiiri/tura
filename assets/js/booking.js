// Date request form on /book/: checks the dates and shows an estimated total.
(function () {
  // Change prices and opening dates here.
  var RATES = { Basic: 14000, Premium: 18000 }; // KES per night
  var OPENS = { 'Sagana': '2027-02-01', 'Naro Moru': '2027-06-01' }; // earliest check-in
  var MIN_NIGHTS = 2;
  var MIDWEEK_DISCOUNT = 0.3;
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
    return Math.max(tomorrow, parse(OPENS[place.value]));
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

  function update() {
    var earliest = earliestCheckIn();
    var start = parse(checkIn.value);
    var end = parse(checkOut.value);
    var startOk = start >= earliest;
    var minEnd = (startOk ? start : earliest) + MIN_NIGHTS * DAY;

    checkIn.min = toISO(earliest);
    checkOut.min = toISO(minEnd);
    checkIn.setCustomValidity(checkIn.value && !startOk
      ? 'The earliest check-in at ' + place.value + ' is ' + formatDate(earliest) + '.' : '');
    checkOut.setCustomValidity(checkOut.value && end < minEnd
      ? 'Stays are at least two nights, so check-out is ' + formatDate(minEnd) + ' or later.' : '');
    guests.setCustomValidity(cabin.value === 'Basic' && guests.value === 'More than 2'
      ? 'The Basic sleeps 2. Choose the Premium and tell us how many you are in the note.' : '');

    find('[data-hint]').textContent = checkIn.validationMessage && checkIn.value ? checkIn.validationMessage
      : checkOut.validationMessage && checkOut.value ? checkOut.validationMessage
      : 'Two-night minimum. ' + place.value + ' takes requests from ' + formatDate(earliest) + '.';

    var ready = startOk && end >= minEnd;
    find('[data-empty]').hidden = ready;
    find('[data-quote]').hidden = !ready;
    find('[data-field-nights]').value = '';
    find('[data-field-total]').value = '';
    if (!ready) return;

    var nights = Math.round((end - start) / DAY);
    var midweek = 0;
    for (var night = start; night < end; night += DAY) {
      if (MIDWEEK_DAYS.indexOf(new Date(night).getUTCDay()) !== -1) midweek++;
    }
    var rate = RATES[cabin.value];
    var midweekRate = Math.round(rate * (1 - MIDWEEK_DISCOUNT));
    var weekend = nights - midweek;
    var total = weekend * rate + midweek * midweekRate;

    find('[data-stay]').textContent = 'The ' + cabin.value + ', ' + place.value + '. '
      + formatDate(start) + ' to ' + formatDate(end) + '.';
    var lines = find('[data-lines]');
    lines.textContent = '';
    if (weekend) addLine(lines, plural(weekend, 'weekend night') + ' at ' + money(rate), weekend * rate);
    if (midweek) addLine(lines, plural(midweek, 'midweek night') + ' at ' + money(midweekRate), midweek * midweekRate);
    find('[data-total]').textContent = money(total);
    find('[data-field-nights]').value = nights;
    find('[data-field-total]').value = money(total);
  }

  var requested = new URLSearchParams(location.search).get('cabin');
  if (Object.prototype.hasOwnProperty.call(RATES, requested)) cabin.value = requested;

  form.addEventListener('input', update);
  form.addEventListener('change', update);
  window.addEventListener('pageshow', update); // the browser may restore old values
  update();
})();
