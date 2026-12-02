// Shared by the browser (app.js) and the server (netlify/functions/api.mjs): event types, trip steps, time-zone helpers.

// Every event type the template knows. site.json "eventTypes" picks which ones a group sees, in order.
export const EVENT_TYPES = {
  trip:     { label: "Trip",        title: "Trip",         emoji: "🧳" },
  dinner:   { label: "Dinner",      title: "Dinner",       emoji: "🍽️" },
  party:    { label: "Party",       title: "Party",        emoji: "🎉" },
  holiday:  { label: "Holiday",     title: "Holiday",      emoji: "🎄" },
  birthday: { label: "Birthday",    title: "Birthday",     emoji: "🎂" },
  reunion:  { label: "Reunion",     title: "Reunion",      emoji: "🫶" },
  game:     { label: "Game night",  title: "Game Night",   emoji: "🎲" },
  brunch:   { label: "Brunch",      title: "Brunch",       emoji: "🥞" },
  outing:   { label: "Outing",      title: "Outing",       emoji: "🥾" },
  surprise: { label: "Surprise",    title: "Surprise",     emoji: "🤫" },
  custom:   { label: "Other",       title: "",             emoji: "📌" },
};

// Every trip step the template knows. site.json "tripSteps" picks which ones a group uses, in order. "who" always comes first.
export const TRIP_STEPS = {
  who:        { label: "Who's in",   blurb: "Are you coming?" },
  lodging:    { label: "Lodging",    blurb: "Where we're staying." },
  rooms:      { label: "Beds",       blurb: "Pick where you'll sleep." },
  rides:      { label: "Rides",      blurb: "Who's driving, who's riding." },
  meals:      { label: "Meals",      blurb: "What we're eating and who's on it." },
  groceries:  { label: "Groceries",  blurb: "The shopping list." },
  activities: { label: "Activities", blurb: "Ideas. Tap I'm in on the ones you'd do." },
  bring:      { label: "Bring",      blurb: "Who's bringing what." },
  tab:        { label: "Costs",      blurb: "Shared costs, split evenly among everyone who's in." },
  photos:     { label: "Photos",     blurb: "One shared album." },
};

// Each trip's group chatter has its own page, reached from the chat button and the ☰ menu (not a step to finish).
export const CHAT_PAGE = { key: "chat", label: "Group chatter", blurb: "Questions, ideas, anything goes." };

export const typesFor = (site) => (site?.eventTypes?.length ? site.eventTypes : Object.keys(EVENT_TYPES)).filter((k) => EVENT_TYPES[k]);
export const stepsFor = (site) => ["who", ...(site?.tripSteps || Object.keys(TRIP_STEPS)).filter((k) => k !== "who" && TRIP_STEPS[k])];

// Meal slots for a trip: dinner the first night, three meals each full day, breakfast the last morning (lunch for a one-day trip).
export function mealSlots(start, end) {
  const out = [];
  const t0 = Date.parse(`${start}T12:00:00Z`), t1 = Date.parse(`${end}T12:00:00Z`);
  const FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const dayName = (t) => FULL[(new Date(t).getUTCDay() + 6) % 7];
  for (let t = t0; t <= t1; t += 864e5) {
    const meals = t === t0 && t === t1 ? ["lunch"] : t === t0 ? ["dinner"] : t === t1 ? ["breakfast"] : ["breakfast", "lunch", "dinner"];
    for (const m of meals) out.push(`${dayName(t)} ${m}`);
  }
  return out.slice(0, 30);
}

// ---------- time zones: everything is shown and decided in the group's zone (site.json "timezone") ----------
// Minutes to add to UTC to get local time in tz at that moment (handles daylight saving).
export function tzOffsetMin(tz, at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(at).filter((x) => x.type !== "literal").map((x) => [x.type, Number(x.value)]));
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return Math.round((asUTC - at.getTime()) / 60000);
}
// Today's date (YYYY-MM-DD) in tz.
export const todayIn = (tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
// ISO time → value for <input type="datetime-local"> in tz.
export const isoToLocalInput = (iso, tz) => {
  if (!iso) return "";
  const t = new Date(iso);
  return new Date(t.getTime() + tzOffsetMin(tz, t) * 60000).toISOString().slice(0, 16);
};
// <input type="datetime-local"> value (in tz) → ISO with the right offset.
export const localInputToIso = (v, tz) => {
  if (!v) return null;
  const guess = new Date(`${v}:00Z`);
  const off = tzOffsetMin(tz, new Date(guess.getTime() - tzOffsetMin(tz, guess) * 60000));
  return new Date(guess.getTime() - off * 60000).toISOString();
};
