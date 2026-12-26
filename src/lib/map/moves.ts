/**
 * The event data of a move of the map that the user did not ask for, such as
 * to the start view of a node. All other moves count as a choice of the user.
 */
interface MoveOrigin {
  isAutomatic: boolean
}

export function moveOrigin(isAutomatic: boolean): MoveOrigin {
  return { isAutomatic }
}

export function isAutomaticMove(event: object): boolean {
  return (event as Partial<MoveOrigin>).isAutomatic === true
}
