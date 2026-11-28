// The priority rule (PLAN.md section 4.2). Pure function, no side effects.

/**
 * @param {Array<{id:string, kind:'custom'|'discord', on:boolean, online:boolean, idle:boolean, idleWaits:boolean}>} rows
 *   Sources in priority order (highest first).
 * @param {{pin: null | {id:string, until:number}, now:number}} opts
 * @returns {string|null} The id of the winner, or null when nothing can show.
 */
function pickWinner(rows, { pin = null, now = Date.now() } = {}) {
  // Steps 1 and 2: remove sources that are off or offline.
  const left = rows.filter((r) => r.on && r.online);
  if (left.length === 0) return null; // step 8

  // Step 3: a valid pin wins.
  if (pin && pin.until > now && left.some((r) => r.id === pin.id)) return pin.id;

  // Step 4: idle sources with "idle cards wait" move below all others.
  const waits = (r) => r.idle && r.idleWaits;
  const active = left.filter((r) => !waits(r));
  const ordered = active.length > 0 ? active : left;

  // Step 5: the highest source that is left wins.
  return ordered[0].id;
}

module.exports = { pickWinner };
