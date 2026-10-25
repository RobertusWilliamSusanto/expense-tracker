/**
 * Memeriksa apakah nama cookie sesuai dengan format cookie sesi Supabase Auth (@supabase/ssr).
 * Mendukung format tunggal maupun format terfragmentasi (chunked cookie):
 * - Format tak bercabang: sb-<projectRef>-auth-token
 * - Format bercabang (chunked): sb-<projectRef>-auth-token.<chunkNumber> (misal .0, .1)
 *
 * Rujukan implementasi resmi chunker @supabase/ssr:
 * node_modules/@supabase/ssr/src/utils/chunker.ts:8 (CHUNK_LIKE_REGEX = /^(.*)[.](0|[1-9][0-9]*)$/)
 */
export function isAuthTokenCookie(cookieName: string): boolean {
  return /^sb-.+-auth-token(?:\.\d+)?$/.test(cookieName);
}
