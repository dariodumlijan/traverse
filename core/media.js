(function (T) {
  'use strict';
  // Read once into owned bytes; wrapping an OS-backed File in Blob alone is not a copy.
  async function copyMedia(source, type = source.type) {
    return new Blob([await source.arrayBuffer()], { type });
  }
  async function recoverMedia(asset, readers) {
    let cause;
    for (const read of readers) {
      try {
        const source = await read();
        if (source) return await copyMedia(source, asset.type);
      } catch (error) { cause = error; }
    }
    const error = new Error(`“${asset.name}” is unavailable. Locate the original file to save this project.`, { cause });
    error.code = 'MEDIA_UNAVAILABLE'; error.asset = asset; throw error;
  }
  function portableProject(project) {
    const snapshot = structuredClone(project), used = new Set();
    for (const scene of snapshot.scenes) {
      for (const field of ['loop', 'transition', 'backwardTransition', 'poster']) if (scene[field]) used.add(scene[field]);
      for (const layer of scene.overlays || []) if (layer.type === 'image') used.add(layer.asset);
    }
    snapshot.assets = snapshot.assets.filter(asset => used.has(asset.id));
    return snapshot;
  }
  Object.assign(T, { copyMedia, recoverMedia, portableProject });
})(globalThis.Traverse = globalThis.Traverse || {});
