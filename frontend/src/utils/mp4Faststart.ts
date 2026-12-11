export type FaststartStatus = 'optimized' | 'not_optimized' | 'unsupported'

const MP4_EXTENSIONS = ['.mp4', '.mov', '.m4v']
const MP4_HEADER_SLICE_BYTES = 512 * 1024 // 512 KB iniciais bastam para localizar ftyp/moov/mdat

function readBoxType(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  )
}

/**
 * Inspeciona boxes de nível raiz de um container ISO BMFF (MP4/MOV) em memória.
 * Retorna 'optimized' se o átomo 'moov' aparecer antes de 'mdat', ou 'not_optimized' se 'mdat' vier antes.
 */
export function inspectMp4FaststartBuffer(buffer: ArrayBuffer): FaststartStatus {
  if (!buffer || buffer.byteLength < 12) return 'unsupported'

  const view = new DataView(buffer)
  let offset = 0
  let sawValidRootBox = false

  while (offset + 8 <= view.byteLength) {
    const rawSize = view.getUint32(offset, false)
    const boxType = readBoxType(view, offset + 4)

    if (offset === 0 && boxType !== 'ftyp') {
      return 'unsupported'
    }
    sawValidRootBox = true

    if (boxType === 'moov') return 'optimized'
    if (boxType === 'mdat') return 'not_optimized'

    let boxSize = rawSize
    if (rawSize === 1) {
      if (offset + 16 > view.byteLength) break
      const high = view.getUint32(offset + 8, false)
      const low = view.getUint32(offset + 12, false)
      boxSize = high * 4294967296 + low
    } else if (rawSize === 0) {
      break
    }

    if (boxSize < 8) return 'unsupported'
    offset += boxSize
  }

  return sawValidRootBox ? 'unsupported' : 'unsupported'
}

async function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer()
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

/**
 * Lê apenas os primeiros 512 KB de um arquivo de vídeo local no navegador
 * para identificar se o MP4 foi exportado com Fast Start (moov atom no início).
 */
export async function checkMp4Faststart(file: File): Promise<FaststartStatus> {
  const lowerName = (file.name || '').toLowerCase()
  const isMp4OrMov =
    file.type === 'video/mp4' ||
    file.type === 'video/quicktime' ||
    MP4_EXTENSIONS.some((ext) => lowerName.endsWith(ext))

  if (!isMp4OrMov) {
    return 'unsupported'
  }

  try {
    const slice = file.slice(0, Math.min(file.size, MP4_HEADER_SLICE_BYTES))
    const buffer = await readBlobAsArrayBuffer(slice)
    return inspectMp4FaststartBuffer(buffer)
  } catch {
    return 'unsupported'
  }
}
