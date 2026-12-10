// Node 测试环境没有 DOM / WebGL，渲染层只需能被导入，不会被实例化。
// 这里只提供 pixi-renderer.js 在模块顶层读取的常量。
export const BLEND_MODES = { NORMAL: 0, ADD: 1, MULTIPLY: 2, SCREEN: 3 };
