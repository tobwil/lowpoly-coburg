// Team names for the Schulmodus, shared by the map (school.js) and the teacher page (schule-page.js), which must not
// load school.js: that one starts or carries on a class run as soon as it is loaded.

/** names to tap for a group that came without one; the teacher page fills them in as suggestions */
export const TEAMS = ['Türmer', 'Drache', 'Falke', 'Löwe', 'Ritter', 'Eule', 'Fuchs', 'Biber', 'Adler', 'Igel', 'Luchs', 'Bär'];

/** a team name as typed: one line, no markup characters, at most 24 characters, without a "Team" in front (it is added) */
export function cleanTeam(s) { return String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().replace(/^team\s+/i, '').slice(0, 24).trim(); }
