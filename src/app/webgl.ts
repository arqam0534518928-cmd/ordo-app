let supported:boolean|undefined;

// Share the capability check across the background and all figure views.
export function supportsWebGL() {
  if(supported===undefined) {
    const gl=document.createElement("canvas").getContext("webgl2");
    supported=!!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return supported;
}
