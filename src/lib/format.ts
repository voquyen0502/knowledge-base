/** "45 phút", "3 giờ", "3 giờ 20 phút". Shared by build-time pages and browser scripts. */
export function formatDuration(minutes: number): string {
	const total = Math.max(0, Math.round(minutes));
	const hours = Math.floor(total / 60);
	const rest = total % 60;
	if (hours === 0) return `${rest} phút`;
	return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`;
}
