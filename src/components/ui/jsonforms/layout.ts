/*
 * Helpers of the JSON Forms layouts: the nesting depth of groups, the
 * classes per depth, and which errors belong to a category.
 */
import {
  composePaths,
  getControlPath,
  isControl,
  toDataPath,
  type UISchemaElement,
} from '@jsonforms/core'
import type { ErrorObject } from 'ajv'
import { inject, provide, type InjectionKey } from 'vue'

/** Groups deeper than this look like the deepest one */
export const MAX_GROUP_DEPTH = 3

const groupDepthKey: InjectionKey<number> = Symbol('jsonFormsGroupDepth')

/**
 * The depth of a group or nested object, starting at 1 for the outermost
 * one, and provides it to the groups inside.
 */
export function useGroupDepth(): number {
  const depth = inject(groupDepthKey, 0) + 1
  provide(groupDepthKey, depth)
  return depth
}

/** The heading element of a group legend: h3 at depth 1, at most h6 */
export function groupHeadingTag(depth: number): string {
  return `h${Math.min(depth + 2, 6)}`
}

const groupFrameClasses: Record<number, string> = {
  1: 'tw:rounded-(--ui-radius-container) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border) tw:px-3 tw:pt-1 tw:pb-3',
  2: 'tw:border-0 tw:border-s-2 tw:border-solid tw:border-(--ui-border) tw:ps-3',
  3: 'tw:border-0 tw:ps-3',
}

const groupHeadingClasses: Record<number, string> = {
  1: 'tw:text-base tw:font-semibold tw:text-(--ui-on-surface)',
  2: 'tw:text-(length:--ui-font-size) tw:font-semibold tw:text-(--ui-on-surface)',
  3: 'tw:text-(length:--ui-font-size) tw:font-medium tw:text-(--ui-muted)',
}

function clampDepth(depth: number): number {
  return Math.max(1, Math.min(depth, MAX_GROUP_DEPTH))
}

/** Classes of the fieldset of a group: a frame, a rule, then only an indent */
export function groupClasses(depth: number): string {
  return [
    'tw:m-0 tw:min-w-0 tw:p-0 tw:flex tw:flex-col tw:gap-3',
    groupFrameClasses[clampDepth(depth)],
  ].join(' ')
}

/** Classes of the heading in the legend of a group */
export function groupLegendClasses(depth: number): string {
  return [
    'tw:m-0 tw:leading-normal',
    groupHeadingClasses[clampDepth(depth)],
  ].join(' ')
}

/** The data paths of the controls in a ui schema element and its children */
export function controlPaths(
  uischema: UISchemaElement,
  basePath: string,
): string[] {
  if (isControl(uischema)) {
    return [composePaths(basePath, toDataPath(uischema.scope))]
  }
  const elements = (uischema as { elements?: UISchemaElement[] }).elements
  return (elements ?? []).flatMap((element) => controlPaths(element, basePath))
}

/** The data paths of errors, as JSON Forms matches them with controls */
export function errorPaths(errors: (ErrorObject | undefined)[]): string[] {
  return errors
    .filter((error): error is ErrorObject => error !== undefined)
    .map((error) => getControlPath(error))
}

/**
 * Whether an error belongs to a control in the element, or to a property
 * inside an object or array control in it.
 */
export function hasErrorsIn(
  uischema: UISchemaElement,
  basePath: string,
  paths: string[],
): boolean {
  const controls = controlPaths(uischema, basePath)
  return paths.some((path) =>
    controls.some(
      (control) =>
        control === '' || path === control || path.startsWith(`${control}.`),
    ),
  )
}
