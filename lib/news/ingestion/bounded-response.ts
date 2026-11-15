/** Bound bytes while streaming, before parsing XML/JSON or allocating full bodies. */
export async function readBoundedResponseText(response: Response, maxBytes: number): Promise<string> {
  if (Number(response.headers?.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw new Error('Provider response exceeds size limit');
  }
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error('Provider response exceeds size limit');
    return text;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new Error('Provider response exceeds size limit');
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally { reader.releaseLock(); }
}
