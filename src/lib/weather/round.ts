/** 2 decimals (~1 km): the only precision that leaves the server (SPEC §7). */
export const roundCoord = (n: number) => Math.round(n * 100) / 100;
