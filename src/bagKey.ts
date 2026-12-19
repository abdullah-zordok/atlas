const prefix = "atlas.packing.v1.";
export const bagKey = (tripId: string) => prefix + tripId;
export function clearBags(tripId?: string) {
  if (tripId !== undefined) localStorage.removeItem(bagKey(tripId));
  else
    for (const key of Object.keys(localStorage))
      if (key.startsWith(prefix)) localStorage.removeItem(key);
}
