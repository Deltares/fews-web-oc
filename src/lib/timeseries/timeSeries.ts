import { JsonObject, JsonProperty } from 'typescript-json-serializer'
import type { SeriesHeader } from './types/SeriesHeader.js'
import type { SeriesData } from './types/SeriesData.js'
import {
  SeriesResource,
  SeriesRequest,
  SeriesUrlRequest,
  SeriesDerived,
} from './timeSeriesResource.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import type { Domains } from '@deltares/fews-pi-requests'

const timeSeriesResourceType = (resource: SeriesResource) => {
  switch (resource.type) {
    case 'DdApiRequest':
      return SeriesRequest
    case 'FewsPiRequest':
      return SeriesRequest
    case 'UrlRequest':
      return SeriesUrlRequest
    case 'Derived':
      return SeriesDerived
    default:
      return SeriesResource
  }
}

@JsonObject()
export class Series {
  @JsonProperty()
  id: string

  @JsonProperty()
  type = 'TimeSeries'

  @JsonProperty()
  header: SeriesHeader

  @JsonProperty({ type: timeSeriesResourceType })
  resource: SeriesResource | SeriesRequest | SeriesUrlRequest | SeriesDerived

  data?: SeriesData[]
  start?: Date
  end?: Date
  lastUpdated?: Date
  domains?: Domains[]
  /** The time the values of a vertical profile are of */
  profileTime?: Date
  missingValue?: string
  ensemble?: {
    requestKey: string
    memberId: string
  }

  constructor(
    resource: SeriesResource | SeriesRequest | SeriesUrlRequest | SeriesDerived,
  ) {
    this.resource = resource
    this.header = {}
    this.id = this.resourceHash
  }

  get resourceHash(): string {
    return bytesToHex(sha256(utf8ToBytes(JSON.stringify(this.resource))))
  }

  idIsValid(): boolean {
    return this.id === this.resourceHash
  }

  clone(): Series {
    return Object.assign(Object.create(Object.getPrototypeOf(this)), this)
  }
}
