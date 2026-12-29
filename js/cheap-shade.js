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
// 12-30 色調：直接畫到畫面的每一點，原本 4 次矩陣、3 次對數、6 次次方（three r160 的 AgX 再轉成螢幕顏色）→ 3 次矩陣、3 次對數、3 次開根號
//   前兩個矩陣先乘好；「2.2 次方」和「轉螢幕顏色」幾乎抵銷，剩下的用擬合的係數補：跟原式最多差 2 階（滿分 255）、平均不到半階
//   原式遇到很深的藍、黃會算出負的，轉螢幕顏色時變成無效數字、那個顏色被當成 0；這裡算出來的是該有的值，所以體育館暗處有些點會差 4～8 階，看不出來
//   電腦比賽走後製（OutputPass），不受影響；只適用 AgX，要換別種色調時這段要拿掉（tests/verify-cheap-shade.cjs 會擋）
const TONE = `vec3 poTone( vec3 color ) {
	vec3 x = clamp( log2( max( mat3( 0.544812, 0.140419, 0.088817, 0.373797, 0.754108, 0.178860, 0.081381, 0.105397, 0.732315 ) * ( toneMappingExposure * color ), 1e-10 ) ) * 0.0606061 + 0.7559958, 0.0, 1.0 );
	x = ( ( ( ( ( 15.141967 * x - 40.249557 ) * x + 32.437153 ) * x - 6.397627 ) * x - 0.108068 ) * x + 0.252394 ) * x - 0.020937;
	x = max( mat3( 1.346013, -0.356867, -0.185369, -0.084162, 3.655965, -0.136401, -0.011022, -0.042821, 1.617141 ) * x, 0.0 );
	x = mat3( 1.011287, -0.089556, -0.009197, -0.057572, 0.098904, -0.009350, -0.044152, -0.005780, 0.604010 ) * ( x * x );
	vec3 s = sqrt( max( x, 0.0 ) + 0.00133334 );
	return ( ( 0.204576 * s - 0.531369 ) * s + 1.359817 ) * s - 0.048260 + 10.672353 * min( x, 0.0 );
}
`;
export function cheapTone(SC) {
  const P = SC.tonemapping_pars_fragment, F = SC.tonemapping_fragment, L = 'gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );';
  if (!P.includes('vec3 AgXToneMapping(') || !F.includes(L) || !SC.colorspace_fragment.includes('linearToOutputTexel( gl_FragColor )')) return false;
  SC.tonemapping_pars_fragment = P + '\n' + TONE;
  SC.tonemapping_fragment = F.replace(L, 'gl_FragColor.rgb = poTone( gl_FragColor.rgb );\n\t#define PO_TONED');   // 出來已經是螢幕顏色，後面那步就不用再轉；沒經過色調的照舊
  SC.colorspace_fragment = '#ifndef PO_TONED\n' + SC.colorspace_fragment + '\n#endif';
  return true;
}
