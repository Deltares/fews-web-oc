/** What the run line gives up for room, in this order. */
export const RunLineLevel = {
  Full: 0,
  /**
   * The link to the task overview is its icon, and in a toolbar the switches
   * are too
   */
  LinkIcon: 1,
  /** T0 is without its year, unless that is long ago */
  NoYear: 2,
  /** The oldest run is index, age and status */
  Short: 3,
  /** Names are cut off to a few characters */
  ShortNames: 4,
  /** The oldest run is in the list */
  List: 5,
  /** The status and the warning are their icon */
  Icons: 6,
  /** No names */
  NoNames: 7,
  /** No dots between the parts, less room between them, "+2" for "+2 runs" */
  Compact: 8,
  /** More than one line: all of the above still does not fit */
  Wrap: 9,
} as const
