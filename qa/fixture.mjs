export function fixture() {
  const id = "atlas-demo";
  return {
    version: 11,
    lang: 0,
    active: id,
    selected: "paris",
    saved: ["paris0"],
    trips: [
      {
        id,
        slug: "paris",
        clock: "iana",
        name: "",
        party: 3,
        room: 100,
        date: "2026-07-10",
        limit: 1500,
        currency: "USD",
        days: [
          {
            city: "paris",
            transport: 0,
            extra: 0,
            label: "",
            stops: [{ place: 0, start: 540, duration: 60, price: 40 }],
          },
          {
            city: "dubai",
            transport: 0,
            extra: 0,
            label: "",
            transfer: {
              previous: true,
              start: 1380,
              duration: 360,
              price: 420,
            },
            stops: [{ place: 0, start: 600, duration: 60, price: 35 }],
          },
        ],
        book: {
          aliases: [],
          entries: [
            {
              label: "Expense 1",
              payer: 0,
              cents: 10000,
              equal: true,
              shares: [
                [0, 3334],
                [1, 3333],
                [2, 3333],
              ],
            },
          ],
        },
      },
    ],
  };
}
