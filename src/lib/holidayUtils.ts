import { format } from 'date-fns';

/**
 * Korean National Holidays for 2026
 * Format: 'MM-dd'
 */
const KOREAN_HOLIDAYS_2026: { [key: string]: string } = {
  '01-01': '신정',
  '02-16': '설날',
  '02-17': '설날',
  '02-18': '설날',
  '03-01': '어린이날', // Wait, 3/1 is Independence Movement Day
  '03-02': '대체공휴일(삼일절)',
  '05-05': '어린이날',
  '05-24': '부처님 오신 날',
  '05-25': '대체공휴일(부처님 오신 날)',
  '06-06': '현충일',
  '08-15': '광복절',
  '08-17': '대체공휴일(광복절)',
  '09-24': '추석',
  '09-25': '추석',
  '09-26': '추석',
  '09-28': '대체공휴일(추석)',
  '10-03': '개천절',
  '10-05': '대체공휴일(개천절)',
  '10-09': '한글날',
  '12-25': '성탄절',
};

// Fix 03-01 label
KOREAN_HOLIDAYS_2026['03-01'] = '삼일절';

export function getHolidayName(date: Date): string | null {
  const mmdd = format(date, 'MM-dd');
  return KOREAN_HOLIDAYS_2026[mmdd] || null;
}

export function isNationalHoliday(date: Date): boolean {
  return !!getHolidayName(date);
}
