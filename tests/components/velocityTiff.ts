/** The velocities of 2 x 2 pixels as FEWS sends them for streamlines */
export function createVelocityTiff(red = 200, green = 200) {
  const velocityScale = [2 / 255, 2 / 255, 0]
  const velocityOffset = [-1, -1, 0, 0, 0, 0]
  const tiff = Buffer.alloc(300)
  const [bitsAt, pixelsAt, doublesAt] = [200, 208, 220]
  let entryAt = 10
  const addEntry = (
    tag: number,
    type: number,
    count: number,
    value: number,
  ) => {
    tiff.writeUInt16LE(tag, entryAt)
    tiff.writeUInt16LE(type, entryAt + 2)
    tiff.writeUInt32LE(count, entryAt + 4)
    tiff.writeUInt32LE(value, entryAt + 8)
    entryAt += 12
  }
  const [short, long, double] = [3, 4, 12]
  tiff.write('II*\0')
  tiff.writeUInt32LE(8, 4)
  tiff.writeUInt16LE(11, 8)
  addEntry(256, short, 1, 2) // Width
  addEntry(257, short, 1, 2) // Height
  addEntry(258, short, 3, bitsAt)
  addEntry(259, short, 1, 1) // No compression
  addEntry(262, short, 1, 2) // RGB
  addEntry(273, long, 1, pixelsAt)
  addEntry(277, short, 1, 3) // Samples per pixel
  addEntry(278, short, 1, 2) // Rows per strip
  addEntry(279, long, 1, 12) // Bytes of the pixels
  addEntry(33550, double, 3, doublesAt)
  addEntry(33922, double, 6, doublesAt + 24)
  ;[8, 8, 8].forEach((bits, i) => tiff.writeUInt16LE(bits, bitsAt + 2 * i))
  for (let at = pixelsAt; at < pixelsAt + 12; at += 3) {
    tiff.set([red, green, 200], at)
  }
  ;[...velocityScale, ...velocityOffset].forEach((value, i) =>
    tiff.writeDoubleLE(value, doublesAt + 8 * i),
  )
  return tiff
}
