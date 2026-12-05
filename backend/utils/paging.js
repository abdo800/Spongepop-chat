/*
 * utils/paging.js
 * ------------------------------------------------------------
 * Reads and validates the ?after=<id>&limit=<n> query parameters used by the
 * group chat and the direct chat. Never trust user input: both must be whole
 * numbers, and the limit has an upper bound.
 *
 * Returns { afterId, limit } or { error: "message" }.
 */

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function parsePaging(query) {
  let afterId = 0;
  if (query.after !== undefined) {
    afterId = Number(query.after);
    // 2147483647 is the biggest id the database can hold
    if (!Number.isSafeInteger(afterId) || afterId < 0 || afterId > 2147483647) {
      return { error: "after must be a whole number, 0 or more" };
    }
  }

  let limit = DEFAULT_LIMIT;
  if (query.limit !== undefined) {
    limit = Number(query.limit);
    if (!Number.isSafeInteger(limit) || limit <= 0 || limit > MAX_LIMIT) {
      return { error: `limit must be a whole number from 1 to ${MAX_LIMIT}` };
    }
  }

  return { afterId, limit };
}

module.exports = { parsePaging, DEFAULT_LIMIT, MAX_LIMIT };
