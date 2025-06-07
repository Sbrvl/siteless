export type CameraChange = {
  /** The selected place must stay in view (its card is open). */
  reveal: boolean;
  /** Places arrived or left (a live run, a filter), not merely changed stage. */
  placesChanged: boolean;
  /** A panel now covers a different part of the map. */
  paddingChanged: boolean;
  /** A place is selected: the open one or the keyboard cursor. */
  hasSelection: boolean;
};

/**
 * How the camera reacts: keep the open place in view, otherwise fit the places as they arrive.
 * Closing a card, or the sheet shrinking after it, leaves the camera where the user looked.
 */
export function cameraMove(change: CameraChange): "reveal" | "follow" | null {
  if (change.reveal) return "reveal";
  if (change.placesChanged || (change.paddingChanged && !change.hasSelection)) return "follow";
  return null;
}

/** The map's padding: what a panel covers plus a margin, so pins never sit under the chrome. */
export type Padding = { top: number; right: number; bottom: number; left: number };
/** What floating chrome covers: the top bar (search card, chips, switch), a side panel, a sheet. */
export type Inset = { top: number; left: number; bottom: number };

/** Below this map width the controls stack top-right and the legend is hidden (globals.css). */
export const NARROW_MAP = 760;
// The legend and controls column at the bottom right is about 105 px wide, plus its 12 px inset.
const CONTROLS_COLUMN = 140;
const BUTTONS_COLUMN = 64;

export const paddingFor = (inset: Inset, mapWidth: number): Padding => ({
  // A pin stands about 40 px above its point; the Layers button sits in the bottom-left corner.
  top: inset.top + 40,
  right: mapWidth > NARROW_MAP ? CONTROLS_COLUMN : BUTTONS_COLUMN,
  left: inset.left + 48,
  bottom: inset.bottom + 72,
});

/** Whether a screen point lies inside the part of the map that the padding leaves visible. */
export function isInView(
  point: { x: number; y: number },
  size: { width: number; height: number },
  padding: Padding,
) {
  return (
    point.x > padding.left &&
    point.x < size.width - padding.right &&
    point.y > padding.top &&
    point.y < size.height - padding.bottom
  );
}

/** Rounded to 5 decimals (about a metre), so a bbox in a URL or query key stays short and stable. */
export const roundBbox = (bbox: [number, number, number, number]) =>
  bbox.map((value) => Math.round(value * 1e5) / 1e5) as [number, number, number, number];

/**
 * Event data for camera moves made on the user's behalf (zoom buttons, a cluster click, Locate):
 * MapLibre passes it on to `movestart` and `moveend`, which have no `originalEvent` for these.
 */
export const USER_MOVE = { byUser: true } as const;

/** Whether a camera move came from the user: a drag or wheel, or a call tagged with USER_MOVE. */
export const movedByUser = (event: { originalEvent?: unknown; byUser?: boolean }) =>
  Boolean(event.originalEvent) || event.byUser === true;

/** Whether two bboxes show the same view, allowing for the URL's rounding (about 10 m). */
export const sameBbox = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((value, index) => Math.abs(value - b[index]) < 1e-4);
