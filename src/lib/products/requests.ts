import type { ProductMetaDataType } from '@/services/useProducts/types.js'
import { createTransformRequestFn } from '../requests/transformRequest.js'
import type { PostResponse } from './types.js'
import { PiArchiveWebserviceProvider } from '@deltares/fews-pi-requests'
import {
  FEWS_PRODUCT_ATTRIBUTE_DELETE,
  getArchiveProducts,
} from '@/services/useProducts/index.js'
import { compareVersions, getFileExtension } from '@/lib/products/utils'
import { getProductURL } from '@/components/products/productTools'
import { type ArchiveProduct } from '@/lib/products/documentDisplay'
import { type IntervalItem } from '@/lib/TimeControl/interval'
import {
  FEWS_PRODUCT_ATTRIBUTE_LOCAL,
  storeLocalProductsMetaData,
  updateLocalProductsMetaDataAttributes,
} from '@/lib/products/local'

/**
 * Determines if a given string contains HTML content.
 *
 * @param str - The string to check for HTML content.
 * @returns `true` if the string contains HTML elements, otherwise `false`.
 */
function isHTML(str: string) {
  const doc = new DOMParser().parseFromString(str, 'text/html')
  return Array.from(doc.body.childNodes).some((node) => node.nodeType === 1)
}

/**
 * Detects the MIME content type of the provided content based on its binary header or HTML structure.
 *
 * @param content - The content to analyze, typically a binary buffer or string.
 * @returns The detected MIME type as a string (e.g., 'image/png', 'html', or 'unknown').
 */
export function getContentType(content: any): string {
  const arr = new Uint8Array(content).subarray(0, 4)
  let header = ''
  let type = ''
  for (const part of arr) {
    header += part.toString(16)
  }
  switch (header) {
    case '89504e47':
      type = 'image/png'
      break
    case '47494638':
      type = 'image/gif'
      break
    case 'ffd8ffe0':
    case 'ffd8ffe1':
    case 'ffd8ffe2':
    case 'ffd8ffe3':
    case 'ffd8ffe8':
      type = 'image/jpeg'
      break
    default:
      if (isHTML(content)) {
        type = 'text/html'
      } else {
        type = 'unknown' // Or you can use the blob.type as fallback
      }
  }
  return type
}

/**
 * Maps a MIME content type to a corresponding file extension.
 *
 * @param contentType - The MIME type string (e.g., 'image/png').
 * @returns The file extension as a string (e.g., 'png', 'html', or 'txt').
 */
export function getContentExtension(contentType: string): string {
  switch (contentType.split(';')[0]) {
    case 'image/png':
      return 'png'
    case 'image/gif':
      return 'gif'
    case 'image/jpeg':
      return 'jpeg'
    case 'image/svg+xml':
      return 'svg'
    case 'text/html':
      return 'html'
    default:
      return 'txt'
  }
}

/** Encoded, as names and attributes can have a `&`, `#` or `+` */
function postProductUrl(
  archiveUrl: string,
  parameters: Record<string, string>,
  attributes: Record<string, string | boolean>,
) {
  const query = new URLSearchParams(parameters)
  for (const [key, value] of Object.entries(attributes)) {
    if (key === FEWS_PRODUCT_ATTRIBUTE_LOCAL) continue
    query.append(`attribute(${key})`, String(value))
  }
  // A space as %20, as in the other requests; a real + is already %2B
  return `${archiveUrl}products?${query.toString().replaceAll('+', '%20')}`
}

/**
 * Sends a product to the specified archive URL using a POST request.
 *
 * @param archiveUrl - The base URL of the archive endpoint.
 * @param areaId - The identifier for the area.
 * @param productId - The identifier for the product.
 * @param timeZero - The reference time for the product.
 * @param product - The product content to be sent (string, number, or boolean).
 * @param attributes - Additional attributes to include in the request as key-value pairs.
 * @returns A promise that resolves to the metadata of the posted product.
 * @throws Will throw an error if the request fails or the response is not OK.
 */
export async function postProduct(
  archiveUrl: string,
  areaId: string,
  sourceId: string,
  timeZero: string,
  content: string | number | boolean,
  filename: string,
  attributes: Record<string, string | boolean>,
): Promise<PostResponse> {
  const url = postProductUrl(
    archiveUrl,
    { areaId, sourceId, timeZero, fileName: filename },
    attributes,
  )

  const encodedKey = encodeURIComponent('productContent')
  const encodedValue = encodeURIComponent(content)
  const formBody = encodedKey + '=' + encodedValue

  const transformRequest = createTransformRequestFn()
  const request = await transformRequest(
    new Request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody,
    }),
  )
  const response = await fetch(request)

  if (!response.ok) {
    const msg = await response.text()
    throw new Error(msg || 'Failed to send request.')
  }

  const responseData = await response.json()
  const metadata = responseData.productsMetadata[0]
  storeLocalProductsMetaData(metadata, { content: String(content) })
  return metadata
}

/**
 * Sends a file as product to the specified archive URL using a POST request.
 *
 * @param archiveUrl - The base URL of the archive endpoint.
 * @param areaId - The identifier for the area.
 * @param productId - The identifier for the product.
 * @param timeZero - The reference time for the product.
 * @param file - The product content to be sent.
 * @param attributes - Additional attributes to include in the request as key-value pairs.
 * @returns A promise that resolves to the metadata of the posted product.
 * @throws Will throw an error if the request fails or the response is not OK.
 */
export async function postFileProduct(
  archiveUrl: string,
  areaId: string,
  sourceId: string,
  timeZero: string,
  file: File,
  attributes: Record<string, string | boolean>,
): Promise<PostResponse> {
  const url = postProductUrl(
    archiveUrl,
    { areaId, sourceId, timeZero },
    attributes,
  )
  const transformRequest = createTransformRequestFn()
  const extension = getFileExtension(file.name)
  const newFileName = extension
    ? file.name.slice(0, -extension.length) + extension
    : file.name

  const renamedFile = new File([file], newFileName, { type: file.type })

  const formData = new FormData()
  formData.append('file', renamedFile)
  const request = await transformRequest(
    new Request(url, {
      method: 'POST',
      body: formData,
    }),
  )
  const response = await fetch(request)

  if (!response.ok) {
    const msg = await response.text()
    throw new Error(msg || 'Failed to send request.')
  }

  const responseData = await response.json()
  const metadata = responseData.productsMetadata[0]
  storeLocalProductsMetaData(metadata, { file: renamedFile })
  return metadata
}

/**
 * Fetches a product from the specified URL based on its metadata.
 * @param baseUrl - The base URL of the archive endpoint.
 * @param metaData - The metadata of the product to be fetched.
 * @returns A promise that resolves to the content of the fetched product.
 * @throws Will throw an error if the request fails or the response is not OK.
 */
export async function fetchProductBlob(
  baseUrl: string,
  metaData: ProductMetaDataType,
): Promise<Blob> {
  const response = await requestProduct(baseUrl, metaData)
  return await response.blob()
}

async function requestProduct(
  baseUrl: string,
  metaData: ProductMetaDataType,
): Promise<Response> {
  const url = getProductURL(baseUrl, metaData)
  const transformRequest = createTransformRequestFn()
  const request = await transformRequest(new Request(url, {}))
  const response = await fetch(request)

  if (!response.ok) {
    const msg = await response.text()
    throw new Error(msg || 'Failed to send request.')
  }

  return response
}

/**
 * Fetches a product as text, to save it again, as from a template. Unlike
 * `fetchProductBlob` it throws when the request ended on another page, such as
 * one to sign in, which would be saved as the product.
 */
export async function fetchProduct(
  baseUrl: string,
  metaData: ProductMetaDataType,
): Promise<string> {
  const response = await requestProduct(baseUrl, metaData)
  const isElsewhere =
    response.redirected &&
    !new URL(response.url).pathname.endsWith('/archive/products/id')
  if (isElsewhere) {
    throw new Error('The request for the product was sent to another page.')
  }
  return await response.text()
}

function isNewer(a: ProductMetaDataType, b: ProductMetaDataType): boolean {
  const difference = compareVersions(a.version, b.version)
  if (difference !== 0) return difference > 0
  return new Date(a.timeZero).getTime() > new Date(b.timeZero).getTime()
}

/**
 * Fetches the latest product metadata based on the provided filter criteria.
 * @param baseUrl - The base URL of the archive endpoint.
 * @param archiveProduct - The archive product criteria to filter the products.
 * @param viewPeriod - The time interval to consider for fetching products.
 * @returns A promise that resolves to the latest product metadata of type `ProductMetaDataType`.
 */
export async function fetchLatestArchiveProduct(
  baseUrl: string,
  archiveProduct: ArchiveProduct,
  viewPeriod: IntervalItem,
) {
  const products = await getArchiveProducts(
    baseUrl,
    [archiveProduct],
    viewPeriod,
  )
  if (products.length === 0) {
    return undefined
  }

  const latestProduct = products.reduce(
    (prev, current) => (isNewer(prev, current) ? prev : current),
    products[0],
  )
  return latestProduct
}

export async function deleteProduct(
  baseUrl: string,
  product: ProductMetaDataType,
): Promise<void> {
  const provider = new PiArchiveWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })
  await provider.postProductAttributes({
    relativePath: product.relativePathMetaDataFile,
    attribute: { [FEWS_PRODUCT_ATTRIBUTE_DELETE]: 'true' },
  })
  updateLocalProductsMetaDataAttributes(product.relativePathMetaDataFile, {
    [FEWS_PRODUCT_ATTRIBUTE_DELETE]: 'true',
  })
}
