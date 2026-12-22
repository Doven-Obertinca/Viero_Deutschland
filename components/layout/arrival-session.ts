export function firstHomeArrival(
  pathname: string,
  reducedMotion: boolean,
  storage: Pick<Storage, "getItem" | "setItem">,
) {
  const key = "viero-arrival";
  if (storage.getItem(key)) return false;
  // An internal entry also consumes this visit, even after a hard navigation.
  storage.setItem(key, "1");
  return pathname === "/" && !reducedMotion;
}
