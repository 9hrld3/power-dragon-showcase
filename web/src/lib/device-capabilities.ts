type NavigatorWithConnection = Navigator & { connection?: { saveData?: boolean } };

export function prefersSavingData(): boolean {
  return (navigator as NavigatorWithConnection).connection?.saveData === true;
}

let webglSupport: boolean | undefined;

export function supportsWebGL(): boolean {
  if (webglSupport === undefined) {
    const context = document.createElement("canvas").getContext("webgl2");
    webglSupport = context !== null;
    // Mobile browsers cap the number of live contexts, so release the probe.
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webglSupport;
}
