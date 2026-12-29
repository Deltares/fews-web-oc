import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import { systemTimeAuthority } from '@/services/system-time'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  ArchiveProductsMetadataAttribute,
  ArchiveProductsMetadataEntry,
  PiArchiveWebserviceProvider,
  type ProductsMetaDataFilter,
} from '@deltares/fews-pi-requests'
import { ref, toValue, watchEffect, type MaybeRefOrGetter } from 'vue'
import { ProductMetaDataType, ProductMetaDataWithoutAttributes } from './types'
import {
  ArchiveProduct,
  ArchiveProductSet,
  Constraints,
} from '@/lib/products/documentDisplay'
import { IntervalItem, intervalToDateRange } from '@/lib/TimeControl/interval'
import { convertJSDateToFewsPiParameter } from '@/lib/date'
import {
  combineProductsMetaData,
  getLocalProductsMetaData,
  removeRemoteFromLocalProductsMetaData,
} from '@/lib/products/local'

export const FEWS_PRODUCT_ATTRIBUTE_DELETE = 'fews:delete'

/**
 * Hook to fetch and manage product metadata based on a given filter.
 *
 * @param filter - A reactive reference or getter function for the product metadata filter.
 * @returns An object containing a reactive reference to the list of product metadata.
 */
export function useProducts(
  baseUrl: string,
  viewPeriod: MaybeRefOrGetter<IntervalItem>,
  archiveProducts: MaybeRefOrGetter<
    ArchiveProductSet[] | ArchiveProduct[]
  > = ref([]),
) {
  const products = ref<ProductMetaDataType[]>([])
  const error = ref<string | null>(null)
  const lastUpdated = ref<Date | null>(null)
  const isLoading = ref<boolean>(false)

  const refresh = async () => {
    if (await fetchProducts()) lastUpdated.value = systemTimeAuthority.now()
  }

  // Only the answer of the last request counts
  let request = 0

  /** False when a newer request took over */
  const fetchProducts = async () => {
    const current = ++request
    error.value = null
    const period = toValue(viewPeriod)
    const [startForecastTime, endForecastTime] = productDateRange(period)

    if (!startForecastTime || !endForecastTime) {
      products.value = []
      // A request that is still under way does not count anymore
      isLoading.value = false
      return true
    }

    const _archiveProducts = toValue(archiveProducts)

    isLoading.value = true

    let answer: ProductMetaDataType[]
    try {
      answer = isArchiveProductSet(_archiveProducts)
        ? await getArchiveProductSets(baseUrl, _archiveProducts, period)
        : await getArchiveProducts(baseUrl, _archiveProducts, period)
    } catch (err) {
      if (current === request) {
        error.value = String(err)
        isLoading.value = false
      }
      throw err
    }
    if (current !== request) return false

    products.value = answer
    isLoading.value = false
    return true
  }

  /** Adds a product that this browser just saved, before the server lists it */
  const addSaved = (relativePathMetaDataFile: string) => {
    const saved = getLocalProductsMetaData({}).filter(
      (product) =>
        product.relativePathMetaDataFile === relativePathMetaDataFile,
    )
    products.value = combineProductsMetaData(products.value, saved)
  }

  const getProductByKey = (key: string) => {
    return products.value.find((product) => product.key === key)
  }

  watchEffect(async () => {
    // The period counts from now
    if (systemTimeAuthority.isAwaitingFews()) {
      isLoading.value = true
      return
    }
    if (await fetchProducts()) lastUpdated.value = systemTimeAuthority.now()
  })

  return {
    products,
    getProductByKey,
    refresh,
    addSaved,
    lastUpdated,
    error,
    isLoading,
  }
}

/** The period to ask the products for, as parameters for FEWS */
function productDateRange(period: IntervalItem) {
  const now = systemTimeAuthority.now()
  const [start, end] = intervalToDateRange(period, now)
  // T0 of an uploaded product is on the clock of the computer. A period that
  // reaches now ends at the later clock, so such a product is not left out.
  const reachesNow = end && end.getTime() >= now.getTime()
  const latestEnd = reachesNow
    ? new Date(Math.max(end.getTime(), Date.now()))
    : end
  return [start, latestEnd].map((date) =>
    date ? convertJSDateToFewsPiParameter(date) : undefined,
  )
}

export async function getArchiveProducts(
  baseUrl: string,
  archiveProducts: ArchiveProduct[],
  viewPeriod: IntervalItem,
) {
  const period = toValue(viewPeriod)
  const [startForecastTime, endForecastTime] = productDateRange(period)

  if (!startForecastTime || !endForecastTime) {
    return []
  }

  const promises: Promise<ProductMetaDataType[]>[] = []
  for (const product of archiveProducts) {
    const filter = {} as ProductsMetaDataFilter
    filter.startForecastTime = startForecastTime
    filter.endForecastTime = endForecastTime
    filter.versionKey = product.versionKeys
      ? ['productId', ...product.versionKeys]
      : ['productId']
    // Set all attributes from the product
    let attributes: Record<string, string> = {}

    product.attributes?.forEach((attr) => {
      if (attr.key && attr.value) {
        attributes[attr.key] = attr.value
      }
    })
    filter.attribute = attributes
    if (product.id) {
      filter.attribute['productId'] = product.id
    }

    promises.push(fetchProductsMetaData(baseUrl, filter))
  }

  const products = await Promise.all(promises)
  return products.flat()
}

async function getArchiveProductSets(
  baseUrl: string,
  archiveProductSets: ArchiveProductSet[],
  viewPeriod: IntervalItem,
) {
  const constraints = toValue(archiveProductSets).map((set) => set.constraints)
  return await getArchiveProductForConstraint(
    baseUrl,
    constraints[0],
    viewPeriod,
  )
}

async function getArchiveProductForConstraint(
  baseUrl: string,
  constraint: Constraints,
  viewPeriod: IntervalItem,
) {
  const [startForecastTime, endForecastTime] = productDateRange(viewPeriod)

  if (!startForecastTime || !endForecastTime) {
    return []
  }
  const filter = {} as ProductsMetaDataFilter
  filter.startForecastTime = startForecastTime
  filter.endForecastTime = endForecastTime

  const allValid = constraint?.allValid
  let attributes: Record<string, string> = {}
  if (allValid) {
    allValid.forEach((constraint) => {
      if (
        constraint.attributeTextEquals?.id &&
        constraint.attributeTextEquals?.equals
      ) {
        attributes = {
          ...attributes,
          [constraint.attributeTextEquals.id]:
            constraint.attributeTextEquals.equals,
        }
      }
    })
  }
  filter.attribute = attributes
  const response = await fetchProductsMetaData(baseUrl, filter, (product) =>
    matchesConstraintProductMetaData(product, constraint),
  )
  return response
}

function filterDeletedProductsMetaData(
  products: ArchiveProductsMetadataEntry[],
): ArchiveProductsMetadataEntry[] {
  const deletedProducts: Record<string, boolean> = {}
  const result: Record<string, ArchiveProductsMetadataEntry[]> = {}

  const getValue = (product: ArchiveProductsMetadataEntry, key: string) => {
    return product.attributes.find((attr) => attr.key === key)?.value
  }

  for (const product of products) {
    const key = `${getValue(product, 'productId')}-${product.timeZero}`
    if (deletedProducts[key]) continue

    if (getValue(product, FEWS_PRODUCT_ATTRIBUTE_DELETE) === 'true') {
      deletedProducts[key] = true
      result[key] = []
      continue
    }

    if (!result[key]) {
      result[key] = []
    }
    result[key].push(product)
  }

  return Object.values(result).flat()
}

/**
 * Fetch product metadata based on a given filter.
 *
 * @param baseUrl - The base URL for the product metadata API.
 * @param filter - The product metadata filter.
 * @returns A promise resolving to the list of product metadata.
 */
export async function fetchProductsMetaData(
  baseUrl: string,
  filter: ProductsMetaDataFilter,
  productFilter?: (product: ArchiveProductsMetadataEntry) => boolean,
): Promise<ProductMetaDataType[]> {
  const provider = new PiArchiveWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  try {
    const response = await provider.getProductsMetaData(filter)
    removeRemoteFromLocalProductsMetaData(response.productsMetadata)

    const remoteProductsMetadata = filterDeletedProductsMetaData(
      response.productsMetadata,
    ).filter((product) => (productFilter ? productFilter(product) : true))
    const remoteProducts = remoteProductsMetadata.map(
      convertToProductMetaDataType,
    )

    const localProducts = getLocalProductsMetaData(filter)

    return combineProductsMetaData(remoteProducts, localProducts)
  } catch (err) {
    console.error(err)
    throw new Error('Error fetching product metadata')
  }
}

/**
 * Excludes specified properties from an object and returns a new object.
 *
 * @typeParam T - The type of the input object.
 * @param obj - The object to exclude properties from.
 * @param excludeProperties - An array of property keys to exclude.
 * @returns A new object without the excluded properties.
 */
function excludeProps<T extends ArchiveProductsMetadataEntry>(
  obj: T,
  excludeProperties: (keyof T)[],
): ProductMetaDataWithoutAttributes {
  return Object.keys(obj).reduce((acc, key) => {
    if (!excludeProperties.includes(key as keyof T)) {
      // @ts-ignore: TypeScript doesn't know that key is a valid key of T
      acc[key] = obj[key]
    }
    return acc
  }, {} as ProductMetaDataWithoutAttributes)
}

/**
 * Converts an array of metadata attributes into a key-value object.
 *
 * @param attrs - An array of metadata attributes.
 * @returns A record where keys are attribute keys and values are attribute values.
 */
export function attributesToObject(
  attrs: ArchiveProductsMetadataAttribute[],
): Record<string, string> {
  return attrs.reduce(
    (acc, attr) => {
      acc[attr.key] = attr.value
      return acc
    },
    {} as Record<string, any>,
  )
}

/**
 * Converts an `ArchiveProductsMetadataEntry` into a `ProductMetaDataType`.
 *
 * @param entry - The metadata entry to convert.
 * @returns The converted product metadata type.
 */
export function convertToProductMetaDataType(
  entry: ArchiveProductsMetadataEntry,
): ProductMetaDataType {
  const attributes: Record<string, string> = attributesToObject(
    entry.attributes,
  )
  const key = keyForProductMetaDataType(entry)
  const copy = excludeProps(entry, ['attributes'])
  // @ts-ignore
  return { key, ...copy, attributes }
}

/**
 * Generates a unique key for a product metadata entry by hashing its properties.
 *
 * @param entry - The metadata entry to generate a key for.
 * @returns The unique key as a string.
 */
export function keyForProductMetaDataType(entry: ArchiveProductsMetadataEntry) {
  const hash = hashObject(
    excludeProps(entry, ['relativePathMetaDataFile', 'relativePathProducts']),
  )
  return hash
}

/**
 * Computes a SHA-256 hash for a given object. Not with crypto.subtle, which
 * browsers do not have on a page with http.
 *
 * @param obj - The object to hash.
 * @returns The hash as a hexadecimal string.
 */
export function hashObject(obj: any): string {
  return bytesToHex(sha256(utf8ToBytes(JSON.stringify(sortObjectKeys(obj)))))
}

/**
 * Recursively sorts the keys of an object to ensure consistent ordering.
 *
 * @param obj - The object to sort.
 * @returns A new object with sorted keys.
 */
function sortObjectKeys(obj: any): any {
  if (Array.isArray(obj)) {
    return obj.map(sortObjectKeys)
  } else if (obj && typeof obj === 'object') {
    return Object.keys(obj)
      .sort() // NOSONAR(S2871) - Sort keys to ensure consistent ordering for hashing
      .reduce((result: any, key) => {
        result[key] = sortObjectKeys(obj[key])
        return result
      }, {})
  }
  return obj
}

function isArchiveProductSet(
  products: ArchiveProductSet[] | ArchiveProduct[],
): products is ArchiveProductSet[] {
  return (products as ArchiveProductSet[])[0]?.constraints !== undefined
}

function matchesConstraintProductMetaData(
  product: ArchiveProductsMetadataEntry,
  constraint: Constraints,
): boolean {
  if (
    product.areaId !== constraint.areaId ||
    product.sourceId !== constraint.sourceId
  ) {
    return false
  }

  if (!constraint.anyValid?.length) {
    return true
  }

  return constraint.anyValid.some((constraint) => {
    const attributeTextEquals = constraint.attributeTextEquals
    if (attributeTextEquals?.id && attributeTextEquals?.equals) {
      return product.attributes.some(
        (attribute) =>
          attribute.key === attributeTextEquals.id &&
          attribute.value === attributeTextEquals.equals,
      )
    }
    return false
  })
}
