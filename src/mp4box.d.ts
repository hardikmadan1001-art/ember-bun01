declare module 'mp4box' {
  interface TrackInfo { id: number; codec: string; video?: { width: number; height: number } }
  interface Sample { cts: number; duration: number; timescale: number; is_sync: boolean; data: Uint8Array }
  interface Stream { buffer: ArrayBuffer; position: number }
  interface Box { write(stream: Stream): void }
  interface File {
    onReady: (info: { videoTracks: TrackInfo[] }) => void;
    onSamples: (id: number, user: unknown, samples: Sample[]) => void;
    onError: (error: unknown) => void;
    appendBuffer(buffer: ArrayBuffer & { fileStart: number }): void; flush(): void; start(): void;
    setExtractionOptions(id: number, user: unknown, settings: { nbSamples: number }): void;
    getTrackById(id: number): { mdia: { minf: { stbl: { stsd: { entries: { avcC?: Box }[] } } } } };
  }
  const module: {
    createFile(): File;
    DataStream: { new (buffer?: ArrayBuffer, offset?: number, endian?: boolean): Stream; BIG_ENDIAN: boolean };
  };
  export default module;
}
