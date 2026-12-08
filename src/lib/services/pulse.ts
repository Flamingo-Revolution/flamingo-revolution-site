// Pulsi i protestës: the open data Diaspora Zbarkon publishes with every new night.
export const PULSE_URL = 'https://www.diaspora-zbarkon.com/pulsi';
const CSV_URL = 'https://www.diaspora-zbarkon.com/pulsi/protest_days.csv';

export type PulseNight = { day: number; date: string; peak: number | null };
export type PulseSummary = { nights: PulseNight[]; last: PulseNight; biggest: PulseNight };

const MONTHS = ['janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor', 'korrik', 'gusht', 'shtator', 'tetor', 'nëntor', 'dhjetor'];

/** The series, or null when the file can't be read: the page then shows only its text and link. */
export async function loadPulse(): Promise<PulseSummary | null> {
	try {
		const response = await fetch(CSV_URL, {
			signal: AbortSignal.timeout(4000),
			// Cloudflare keeps a good copy for an hour, so a new night appears within the hour; errors aren't kept.
			cf: { cacheTtlByStatus: { '200-299': 3600 }, cacheEverything: true }
		} as RequestInit);
		return response.ok ? summarisePulse(await response.text()) : null;
	} catch {
		return null;
	}
}

export function summarisePulse(csv: string): PulseSummary | null {
	// Columns: day,date,video_id,published_peak_index,... The first four never hold commas or quotes.
	const nights = csv.split('\n').flatMap((line) => {
		const m = /^(\d+),(\d{4}-\d{2}-\d{2}),[^,]*,([\d.]*),/.exec(line);
		return m ? [{ day: Number(m[1]), date: m[2], peak: m[3] ? Number(m[3]) : null }] : [];
	});
	if (!nights.length) return null;
	const biggest = nights.reduce((a, b) => ((b.peak ?? -1) > (a.peak ?? -1) ? b : a));
	return { nights, last: nights[nights.length - 1], biggest };
}

/**
 * Line and area paths for a width×height box, on a log scale like Pulsi's own chart.
 * A night without a figure is a gap, never a zero.
 */
export function pulsePaths(nights: PulseNight[], width = 260, height = 96) {
	const figures = nights.flatMap((n) => (n.peak && n.peak > 0 ? [n.peak] : []));
	const lo = Math.log(Math.min(...figures));
	const span = Math.log(Math.max(...figures)) - lo || 1;
	const x = (i: number) => ((i / Math.max(nights.length - 1, 1)) * width).toFixed(1);
	const y = (peak: number) => (height - 8 - ((Math.log(Math.max(peak, Math.exp(lo))) - lo) / span) * (height - 16)).toFixed(1);
	let line = '';
	let area = '';
	let run: string[] = [];
	const close = () => {
		if (!run.length) return;
		// A lone night still shows: a zero-length segment draws as a dot with round caps.
		line += `M${run.join(' L')}${run.length === 1 ? ` L${run[0]}` : ''} `;
		if (run.length > 1) area += `M${run[0].split(',')[0]},${height} L${run.join(' L')} L${run[run.length - 1].split(',')[0]},${height} Z `;
		run = [];
	};
	nights.forEach((n, i) => (n.peak === null ? close() : run.push(`${x(i)},${y(n.peak)}`)));
	close();
	return { line: line.trim(), area: area.trim() };
}

/** "2026-06-20" → "20 qershor". */
export function pulseDate(date: string): string {
	const [, month, day] = date.split('-').map(Number);
	return `${day} ${MONTHS[month - 1]}`;
}

/** "2026-06-20" → "20.06". */
export function pulseShortDate(date: string): string {
	const [, month, day] = date.split('-');
	return `${day}.${month}`;
}
