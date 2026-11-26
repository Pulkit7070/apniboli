const SAMPLE_RATE = 16000;

function tag(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

export function wavProblem(bytes: Uint8Array): string | null {
  if (bytes.byteLength < 44) return "body is too short to be a WAV file";
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (tag(view, 0) !== "RIFF" || tag(view, 8) !== "WAVE") return "body is not a RIFF/WAVE file";
  let offset = 12;
  let format: string | null = null;
  while (offset + 8 <= view.byteLength) {
    const id = tag(view, offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === "fmt ") {
      if (body + 16 > view.byteLength) return "fmt chunk is truncated";
      const audioFormat = view.getUint16(body, true);
      const channels = view.getUint16(body + 2, true);
      const rate = view.getUint32(body + 4, true);
      const bits = view.getUint16(body + 14, true);
      if ((audioFormat !== 1 && audioFormat !== 0xfffe) || channels !== 1 || rate !== SAMPLE_RATE || bits !== 16) {
        return `expected 16 kHz mono 16-bit PCM, got format ${audioFormat}, ${channels} ch, ${rate} Hz, ${bits}-bit`;
      }
      format = "pcm16";
    }
    if (id === "data") {
      if (format === null) return "data chunk comes before fmt chunk";
      if (body >= view.byteLength) return "data chunk is empty";
      return null;
    }
    offset = body + size + (size % 2);
  }
  return format === null ? "fmt chunk is missing" : "data chunk is missing";
}
