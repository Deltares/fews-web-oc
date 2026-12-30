/** What the run line gives up for room, in this order. */
export const RunLineLevel = {
  Full: 0,
  /**
   * The link to the task overview is its icon, and in a toolbar the switches
   * are too
   */
  LinkIcon: 1,
  /** The oldest run is index, age and status */
  Short: 2,
  /** Names are cut off to a few characters */
  ShortNames: 3,
  /** The oldest run is in the list */
  List: 4,
  /** The status and the warning are their icon */
  Icons: 5,
  /** No names */
  NoNames: 6,
  /** No dots between the parts, less room between them, "+2" for "+2 runs" */
  Compact: 7,
  /** More than one line: all of the above still does not fit */
  Wrap: 8,
} as const
