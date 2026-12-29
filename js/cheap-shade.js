// 12-29 使用者「不想變不清楚又想要不會燙，也要不會卡」：每個頂點、每一點都要做的算式換成比較短的寫法，算出來一樣（清晰度、張數都不動）
// 骨架：three r160 每個頂點先乘出兩次 4x4 矩陣才套到點和法線上 → 改成一次一次乘上去，乘法少一半以上
//   js/cloth-move.js 還會用到 skinMatrix 這個名字：留一個同樣意思的
export function cheapSkin(SC) {
  const B = SC.skinbase_vertex, W = 'mat4 boneMatW = getBoneMatrix( skinIndex.w );', N = 'objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;';
  if (!B.includes(W) || !SC.skinnormal_vertex.includes(N) || !SC.skinning_vertex.includes('boneMatX * skinVertex')) return false;
  SC.skinbase_vertex = B.replace(W, W + '\n\tmat4 poSkin = skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW;\n\t#define skinMatrix ( bindMatrixInverse * poSkin * bindMatrix )');
  SC.skinnormal_vertex = '#ifdef USE_SKINNING\n\tobjectNormal = ( bindMatrixInverse * ( poSkin * ( bindMatrix * vec4( objectNormal, 0.0 ) ) ) ).xyz;\n\t#ifdef USE_TANGENT\n\t\tobjectTangent = ( bindMatrixInverse * ( poSkin * ( bindMatrix * vec4( objectTangent, 0.0 ) ) ) ).xyz;\n\t#endif\n#endif';
  SC.skinning_vertex = '#ifdef USE_SKINNING\n\ttransformed = ( bindMatrixInverse * ( poSkin * ( bindMatrix * vec4( transformed, 1.0 ) ) ) ).xyz;\n#endif';
  return true;
}
