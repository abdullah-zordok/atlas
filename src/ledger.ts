export type Expense = {
  label: string;
  cents: number;
  payer: number;
  shares: [number, number][];
  equal: boolean;
};
export type TransferNote = { from: number; to: number; amount: number };
export type Settlement = TransferNote & {
  id: string;
  at: number;
  voided?: boolean;
};
export const maxSettlements = 1000;
export type Book = {
  settlements?: Settlement[];
  aliases: string[];
  entries: Expense[];
};
export const maxEntries = 300;
export const blankBook = (): Book => ({ aliases: [], entries: [] });
export function cents(s: string, settlement = false) {
  const m = s
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .match(
      settlement
        ? /^(\d{1,13})(?:[.,٫](\d{1,2}))?$/
        : /^(\d{1,8})(?:[.,٫](\d{1,2}))?$/,
    );
  return m ? Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0")) : -1;
}
export function split(amount: number, ids: number[]): [number, number][] {
  return [...ids]
    .sort((a, b) => a - b)
    .map((id, i) => [
      id,
      Math.floor(amount / ids.length) + Number(i < amount % ids.length),
    ]);
}
export function minimum(book?: Book) {
  return book
    ? book.entries.reduce(
        (n, e) => Math.max(n, e.payer + 1, ...e.shares.map(([id]) => id + 1)),
        (book.settlements ?? []).reduce(
          (n, p) => Math.max(n, p.from + 1, p.to + 1),
          1,
        ),
      )
    : 1;
}
export function validBook(b: Book, party: number) {
  const member = (i: number) => Number.isInteger(i) && i >= 0 && i < party;
  return (
    Array.isArray(b.aliases) &&
    b.aliases.length <= 50 &&
    b.aliases.every((a) => typeof a === "string" && a.length <= 24) &&
    (b.settlements === undefined ||
      (Array.isArray(b.settlements) &&
        b.settlements.length <= maxSettlements &&
        new Set(b.settlements.map((s) => s.id)).size === b.settlements.length &&
        b.settlements.every(
          (s) =>
            typeof s.id === "string" &&
            /^[a-z0-9-]{1,60}$/.test(s.id) &&
            member(s.from) &&
            member(s.to) &&
            s.from !== s.to &&
            Number.isSafeInteger(s.amount) &&
            s.amount > 0 &&
            s.amount <= maxSettlement &&
            Number.isSafeInteger(s.at) &&
            s.at >= 0 &&
            s.at <= 253402300799999 &&
            (s.voided === undefined || typeof s.voided === "boolean"),
        ))) &&
    Array.isArray(b.entries) &&
    b.entries.length <= maxEntries &&
    b.entries.every((e) => {
      if (
        typeof e.label !== "string" ||
        !e.label.trim() ||
        e.label.length > 60 ||
        !Number.isInteger(e.cents) ||
        e.cents <= 0 ||
        e.cents > 9999999999 ||
        typeof e.equal !== "boolean" ||
        !member(e.payer) ||
        !Array.isArray(e.shares) ||
        !e.shares.length ||
        e.shares.length > party
      )
        return false;
      let last = -1,
        sum = 0;
      for (const pair of e.shares) {
        if (!Array.isArray(pair) || pair.length !== 2) return false;
        const [i, v] = pair;
        if (
          !member(i) ||
          i <= last ||
          !Number.isInteger(v) ||
          v < (e.equal ? 0 : 1) ||
          v > e.cents
        )
          return false;
        sum += v;
        last = i;
      }
      return (
        sum === e.cents &&
        (!e.equal ||
          JSON.stringify(e.shares) ===
            JSON.stringify(
              split(
                e.cents,
                e.shares.map(([i]) => i),
              ),
            ))
      );
    })
  );
}
export function balances(book: Book, party: number) {
  const people = Array.from({ length: party }, () => ({ paid: 0, share: 0 }));
  let spent = 0;
  for (const e of book.entries) {
    spent += e.cents;
    people[e.payer].paid += e.cents;
    for (const [i, v] of e.shares) people[i].share += v;
  }
  const net = people.map((p) => p.paid - p.share);
  const sent = people.map(() => 0),
    received = people.map(() => 0);
  let recorded = 0;
  for (const s of book.settlements ?? []) {
    if (s.voided) continue;
    sent[s.from] += s.amount;
    received[s.to] += s.amount;
    net[s.from] += s.amount;
    net[s.to] -= s.amount;
    recorded += s.amount;
  }
  const remaining = net.reduce((a, v) => a + Math.max(0, v), 0),
    balancesById = net.slice();
  const transfers: { from: number; to: number; amount: number }[] = [];
  let to = 0;
  for (let from = 0; from < party; from++) {
    while (net[from] < 0) {
      while (net[to] <= 0) to++;
      const amount = Math.min(-net[from], net[to]);
      net[to] -= amount;
      net[from] += amount;
      transfers.push({ from, to, amount });
    }
  }
  return {
    spent,
    people,
    transfers,
    recorded,
    remaining,
    net: balancesById,
    sent,
    received,
  };
}

const maxSettlement = 8_000_000_000_000;
export const ledgerKey = (book: Book, party: number) =>
  JSON.stringify([party, book]);
export function recordSettlement(
  book: Book,
  party: number,
  proposal: TransferNote,
  value: number,
  expected: string,
  id: string,
  at: number,
): Book | null {
  if (
    expected !== ledgerKey(book, party) ||
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > proposal.amount ||
    value > maxSettlement
  )
    return null;
  if (
    !balances(book, party).transfers.some(
      (t) =>
        t.from === proposal.from &&
        t.to === proposal.to &&
        t.amount === proposal.amount,
    )
  )
    return null;
  const note = { id, at, from: proposal.from, to: proposal.to, amount: value };
  const next = { ...book, settlements: [...(book.settlements ?? []), note] };
  return validBook(next, party) ? next : null;
}
export function reverseSettlement(
  book: Book,
  party: number,
  id: string,
  expected: string,
): Book | null {
  if (
    expected !== ledgerKey(book, party) ||
    !book.settlements ||
    book.settlements
      .slice()
      .reverse()
      .find((s) => !s.voided)?.id !== id
  )
    return null;
  return {
    ...book,
    settlements: book.settlements.map((s) =>
      s.id === id ? { ...s, voided: true } : s,
    ),
  };
}
