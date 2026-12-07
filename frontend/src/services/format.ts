
export function formatKm(meters: number, digits: 1 | 2 = 1): string {
  return (meters / 1000).toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatGap(meters: number): string {
  return meters < 1000 ? `${Math.max(1, Math.round(meters / 10) * 10).toLocaleString('ko-KR')}m` : `${formatKm(meters)}km`;
}

export function formatRunDate(iso: string): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleString('ko-KR', {
    ...(sameYear ? {} : { year: 'numeric' }),
    month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit',
  });
}

export function formatHoursMinutes(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  return hours ? `${hours}시간 ${minutes}분` : `${minutes}분`;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export function runTitle(iso: string): string {
  const date = new Date(iso);
  const hour = date.getHours();
  const slot = hour >= 5 && hour < 9 ? '아침' : hour < 11 && hour >= 9 ? '오전' : hour >= 11 && hour < 14 ? '점심'
    : hour >= 14 && hour < 18 ? '오후' : hour >= 18 && hour < 22 ? '저녁' : '밤';
  return `${WEEKDAYS[date.getDay()]}요일 ${slot} 러닝`;
}

const H3_CELL_AREA_M2 = 15050;
const FOOTBALL_PITCH_M2 = 105 * 68;

export function territoryPitches(cellCount: number): string | null {
  const area = cellCount * H3_CELL_AREA_M2;
  const pitches = Math.round(area / FOOTBALL_PITCH_M2);
  return pitches >= 1 ? `축구장 약 ${pitches.toLocaleString('ko-KR')}개 넓이` : null;
}
