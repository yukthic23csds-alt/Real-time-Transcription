const PCM_WORKLET_SOURCE = `
class Pcm16WorkletProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetSampleRate = (options.processorOptions && options.processorOptions.targetSampleRate) || 16000;
    this.chunkSamples = Math.floor(this.targetSampleRate * 0.16); // ~160ms frames
    this.buffer = new Int16Array(this.chunkSamples);
    this.offset = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channel = input[0];
    const ratio = sampleRate / this.targetSampleRate;
    const outLength = Math.floor(channel.length / ratio);

    for (let i = 0; i < outLength; i++) {
      const srcIndex = Math.min(Math.floor(i * ratio), channel.length - 1);
      const sample = Math.max(-1, Math.min(1, channel[srcIndex]));
      this.buffer[this.offset++] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;

      if (this.offset >= this.chunkSamples) {
        const chunk = this.buffer.slice(0, this.offset);
        this.port.postMessage(chunk.buffer, [chunk.buffer]);
        this.offset = 0;
      }
    }

    return true;
  }
}

registerProcessor("pcm16-worklet", Pcm16WorkletProcessor);
`;

export function createPcmWorkletUrl(): string {
  const blob = new Blob([PCM_WORKLET_SOURCE], {
    type: "application/javascript",
  });
  return URL.createObjectURL(blob);
}
