// 浏览器里 "pixi.js" 由 index.html 的 importmap 解析；Node 里改指向空桩。
const PIXI_STUB_URL = new URL("./pixi-stub.mjs", import.meta.url).href;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "pixi.js") {
    return { url: PIXI_STUB_URL, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
