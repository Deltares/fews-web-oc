import { getLayerId, getSourceId, getSubLayerId } from './utils'

export const mapIds = {
  wms: {
    layer: getLayerId('wms'),
    source: getSourceId('wms'),
    /** The picture to compare with, in the same place of the layer order */
    keptLayer: getSubLayerId(getLayerId('wms'), 'kept'),
    keptSource: getSourceId('wms-kept'),
  },
  location: {
    layer: {
      dataAvailability: getLayerId('data-availability'),
      circle: getLayerId('location-circle'),
      symbol: getLayerId('location-symbol'),
      childSymbol: getLayerId('location-child-symbol'),
      mark: getLayerId('location-mark'),
      text: getLayerId('location-text'),
      fill: getLayerId('location-fill'),
      line: getLayerId('location-line'),
    },
    source: getSourceId('location'),
  },
  coordinate: {
    layer: getLayerId('selected-coordinate'),
    source: getSourceId('selected-coordinate'),
  },
}
