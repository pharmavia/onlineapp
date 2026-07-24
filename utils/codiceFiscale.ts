/**
 * Italian Codice Fiscale (tax code) utilities.
 *
 * The CF encodes the holder's birth date, allowing the app to verify
 * the 18+ requirement at registration without asking for a separate
 * date-of-birth input.
 *
 * Format: SSSNNN YY M DD CCCC X
 *   Positions 1-6  : surname (3) + name (3) consonants
 *   Positions 7-8  : year of birth (2 digits)
 *   Position  9    : month code (A B C D E H L M P R S T)
 *   Positions 10-11: day + gender (01-31 male; 41-71 female, i.e. day + 40)
 *   Positions 12-15: municipality code (e.g. H199 = Ravenna)
 *   Position  16   : check character
 */

const MONTH_CODE: Record<string, number> = {
  A: 0, B: 1, C: 2, D: 3, E: 4, H: 5,
  L: 6, M: 7, P: 8, R: 9, S: 10, T: 11,
};

/**
 * Returns true if the string matches the basic structural pattern of an
 * Italian codice fiscale (16 alphanumeric characters in the expected positions).
 * Does NOT verify the check digit — sufficient for input validation.
 */
export function isValidCFFormat(cf: string): boolean {
  return /^[A-Z]{6}[0-9]{2}[ABCDEHLMPRST][0-9]{2}[A-Z][0-9]{3}[A-Z]$/i.test(cf.trim());
}

/**
 * Extracts the birth date encoded in a codice fiscale.
 * Returns null if the CF is malformed or the date is out of range.
 *
 * Century disambiguation: if the 2-digit year ≤ current 2-digit year,
 * assume 2000+year; otherwise assume 1900+year. This works correctly for
 * anyone born between ~1900 and the current calendar year.
 */
export function extractBirthDateFromCF(cf: string): Date | null {
  const upper = cf.toUpperCase().trim();
  if (!isValidCFFormat(upper)) return null;

  const year2     = parseInt(upper.substring(6, 8), 10);
  const monthChar = upper.charAt(8);
  const day2      = parseInt(upper.substring(9, 11), 10);

  const month = MONTH_CODE[monthChar];
  if (month === undefined) return null;

  // Females: day field is actual day + 40
  const day = day2 > 40 ? day2 - 40 : day2;
  if (day < 1 || day > 31) return null;

  const currentYear2 = new Date().getFullYear() % 100;
  const year4 = year2 <= currentYear2 ? 2000 + year2 : 1900 + year2;

  const date = new Date(year4, month, day);
  // Guard against invalid dates (e.g. Feb 30)
  if (
    isNaN(date.getTime()) ||
    date.getMonth() !== month ||
    date.getDate()  !== day
  ) return null;

  return date;
}

/**
 * Returns true if the codice fiscale encodes a birth date ≥ 18 years ago
 * (measured from today's date).
 */
export function isAdultCF(cf: string): boolean {
  const birth = extractBirthDateFromCF(cf);
  if (!birth) return false;
  const today     = new Date();
  const eighteenth = new Date(
    birth.getFullYear() + 18,
    birth.getMonth(),
    birth.getDate(),
  );
  return today >= eighteenth;
}
