const base = import.meta.env.BASE_URL;

export const assetUrl = (path: string) => new URL(`${base}${path}`, location.href).href;

export const vadAssetPath = "vad/";

export const voskModelPath = "models/vosk-model-small-hi-0.22.tar.gz";
