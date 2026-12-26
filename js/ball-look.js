// 排球的外觀（球館和大廳共用，兩邊的球才會一樣）
// 貼圖由 art/ball_texture.py 事先算好：顏色、法線（每片鼓起、接縫 V 形凹進去、細小凹點）、粗糙度
import * as THREE from 'three';
import { RAMP, SHADE, onShade } from './look-shade.js';

const TEX_VER = 16;   // 重新產生貼圖後要加 1：網址不同，瀏覽器才不會拿之前存下來的舊花紋

// 只影響球，不動球館和人物的燈光
const LIGHT = {
  key: 1.5,     // 主光（明暗分明）
  amb: 0.85,    // 環境光（再低的話，抬頭看高球會太暗）
  spot: 5,      // 主光的高光（集中、俐落）
  refl: 1.1,    // 環境反射（太高深藍會變灰）
  yellow: 0.45, // 補回黃色的飽和度：AgX 色調會把亮黃色混成奶油色，只改貼圖救不回來
  glow: 0.35,   // 發亮提示：球自己的顏色加亮多少
  rim: 0.45,    // 發亮提示：金色邊光
};
const NEW = { bright: 1.45, refl: 0.25, spot: 0.35, rim: 0.3, bump: 0.7 };   // 12-26 新受光（人是 1.9；球照 1.9 黃色會洗成奶油色）
const f = (v) => v.toFixed(3);

function ballShader(shader) {
  Object.assign(shader.uniforms, SHADE); shader.uniforms.uRamp = { value: RAMP };
  shader.fragmentShader = 'uniform float uLk; uniform vec2 uLkK; uniform vec3 uLkA; uniform sampler2D uRamp;\n' + shader.fragmentShader
    .replace('vec3 totalDiffuse =', `reflectedLight.directDiffuse *= ${f(LIGHT.key)};
	reflectedLight.indirectDiffuse *= ${f(LIGHT.amb)};
	reflectedLight.directSpecular *= ${f(LIGHT.spot)};
	reflectedLight.indirectSpecular *= ${f(LIGHT.refl)};
	if (uLk > 0.5) {   // 12-26 跟人同一套受光（look-shade.js）：同樣的亮暗坡度、同樣的亮度，反光收小，邊緣自己帶一圈深色當輪廓
		reflectedLight.directDiffuse = vec3(0.0); reflectedLight.indirectDiffuse *= ${f(NEW.bright / LIGHT.amb)}; reflectedLight.indirectSpecular *= ${f(NEW.refl)}; reflectedLight.directSpecular *= ${f(NEW.spot)};
		#if NUM_DIR_LIGHTS > 0
			vec3 lkL = directionalLights[0].direction, lkC = directionalLights[0].color; float lkD = dot( normal, lkL );
			reflectedLight.directDiffuse = diffuseColor.rgb * RECIPROCAL_PI * lkC * texture2D( uRamp, vec2( lkD * 0.5 + 0.5, 0.5 ) ).r * ${f(NEW.bright)};
			vec3 lkU = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); float lkF = 1.0 - saturate( dot( normalize( vNormal ), normalize( vViewPosition ) ) );
			reflectedLight.directDiffuse += ( diffuseColor.rgb * 0.75 + 0.05 ) * lkC * pow( lkF, 3.0 ) * smoothstep( 0.0, 0.8, dot( normal, lkU ) ) * ${f(NEW.rim)} * uLkK.x;
			reflectedLight.indirectDiffuse *= mix( vec3( 0.90, 0.95, 1.12 ) * uLkA, vec3( 1.0 ), smoothstep( -0.15, 0.45, lkD ) );
		#endif
	}
	vec3 totalDiffuse =`)
    // 黃色區的藍色值壓到略低於 0（AgX 之後才會是飽和的黃）；藍色區的 ballYellow 是 0，白色高光另外加，都不受影響
    // 發亮（totalEmissiveRadiance＝球自己的顏色）要先加進去再補黃色，不然會變成一片霧白；最後再加一圈金色邊光
    .replace('#include <opaque_fragment>', `vec3 ballColor = totalDiffuse + totalEmissiveRadiance;
	float ballYellow = max( min( ballColor.r, ballColor.g ) - ballColor.b, 0.0 );
	ballColor.b = max( ballColor.b - ballYellow * ${f(LIGHT.yellow)}, - 0.2 );
	outgoingLight = ballColor + totalSpecular;
	if (uLk > 0.5) { outgoingLight = max( mix( vec3( dot( outgoingLight, vec3( 0.299, 0.587, 0.114 ) ) ), outgoingLight, 1.12 ), vec3( - 0.2 ) ); outgoingLight = mix( vec3( 0.03, 0.02, 0.028 ), outgoingLight, smoothstep( 0.17, 0.27, dot( normalize( vNormal ), normalize( vViewPosition ) ) ) ); }
	#ifdef BALL_HOT
		outgoingLight += vec3( 1.0, 0.62, 0.12 ) * ( ${f(LIGHT.rim)} * pow( 1.0 - saturate( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 2.0 ) );
	#endif
	#include <opaque_fragment>`)
    // 直接畫到畫面時（大廳、監視器小視窗）：AgX 之後的負值改成 0，不然轉成螢幕顏色會變成無效數字（NaN）
    // 球館先畫到後製用的暫存畫面，這時不能改（黃色補償要靠負值），由 02-render-setup.js 的 OutputPass 處理
    .replace('#include <tonemapping_fragment>', `#include <tonemapping_fragment>
	#ifdef TONE_MAPPING
		gl_FragColor.rgb = max( gl_FragColor.rgb, vec3( 0.0 ) );
	#endif`);
}

// 球款（12-06 七天任務）：classic＝原本的黃藍球、tricolor＝紅白藍 18 片膠面球（art/ball_texture_tricolor.py）、molten＝紅綠白 S 形六角紋（art/ball_texture_molten.py）
// 只換自己畫面上的球；擁有哪些球由資料庫 set_ball 檢查，這裡只記住選了哪一顆
export const BALL_KEY = 'vb.ball';
const BALL_DIR = { classic: '', tricolor: 'tricolor/', molten: 'molten/' };
// 球款清單（裝備面板「排球」分頁、七天任務禮物都用這份）；from＝怎麼拿到
export const BALLS = {
  classic: { name: '經典黃藍球', img: 'assets/img/ball/icon.webp', from: '一開始就有' },
  tricolor: { name: '紅白藍膠面球', img: 'assets/img/ball/tricolor/icon.webp', from: '七天任務第 3 天' },
  molten: { name: '紅綠白旋風球', img: 'assets/img/ball/molten/icon.webp', from: '七天任務第 5 天' },
};
// 測試站（private-test、每次部署的網址、本機）：全部的球都能直接換來試，只存在這台電腦
export const TEST_SITE = typeof location !== 'undefined' && /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
// 12-06 使用者：七天任務（和換球分頁）先只開在測試站，正式站還不要；要上正式站時改成 true
// 12-08 七天任務截止日（台北時間，當天還能領）集中在這裡；管理平台「內容庫 → 七天任務」會改這行，資料庫那邊是 public.week_end()
// 12-24 使用者選「新手固定有」：不再有截止日（9999 年＝沒有期限，supabase/082）；之後要再辦限時的，改回真的日期，期限的字會自己出現
export const WEEK_END = '9999-12-31', WEEK_END_TEXT = WEEK_END.slice(5).split('-').map(Number).join('/'), WEEK_FOREVER = WEEK_END >= '9999';
export const WEEK_ON = true;   // 12-07 使用者：正式站一起開放
// 12-07 七天任務領過哪幾天（裝備面板：第 1 天的耳機、第 7 天的限量 T 恤，領過才出現）：測試站＝本機記的、正式站＝上次從帳號讀回來的
export const WEEK_GOT_KEY = 'vb.week.got', WEEK_TEST_KEY = 'vb.week.test.claimed';
export function weekGot(day) { if (!WEEK_ON) return false; try { return JSON.parse(localStorage.getItem(TEST_SITE ? WEEK_TEST_KEY : WEEK_GOT_KEY) || '[]').includes(day); } catch { return false; } }
export function setMyBall(k) { try { localStorage.setItem(BALL_KEY, k); } catch {} }
export function myBall() { try { const b = localStorage.getItem(BALL_KEY); return BALL_DIR[b] != null ? b : 'classic'; } catch { return 'classic'; } }

// 12-15 開局卡頓紀錄：手機開賽那一格常卡 0.3～0.9 秒＝這三張 2048×1024 貼圖同一格送進顯示卡（一般圖片送的時候才在畫面那條線上解碼）。
//   改成先在背景解碼成 ImageBitmap（送進去快 5 倍以上），onLoad＝每張好了就通知（比賽頁拿去一格送一張）
//   ImageBitmap 不吃 flipY（各瀏覽器不一樣）→ 一律不翻，改用貼圖座標上下翻（repeat.y＝-1）；法線的上下也跟著反過來（makeBallMaterial 的 normalScale）
function loadBallTex(url, onLoad) {
  const t = new THREE.Texture(); t.anisotropy = 8; t.flipY = false; t.repeat.y = -1; t.offset.y = 1; t.userData.vFlip = true;
  const done = (img) => { t.image = img; t.needsUpdate = true; try { onLoad?.(t); } catch (e) { /* 通知失敗不影響球 */ } };
  const plain = () => new THREE.ImageLoader().load(url, done);
  if (typeof createImageBitmap !== 'function' || typeof fetch !== 'function') { plain(); return t; }
  fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => createImageBitmap(b)).then(done, plain);
  return t;
}
export function loadBallTextures(ball = myBall(), onLoad = null) {
  const dir = BALL_DIR[ball] ?? '';
  const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;   // 12-20 手機讀長寬各一半的小圖（tools/make-phone-textures.py），省顯示記憶體
  const load = (name) => loadBallTex(`assets/img/ball/${dir}${phone ? name.replace('.', '.phone.') : name}?v=${TEX_VER}`, onLoad);
  const map = load('ball_color.jpg'), normalMap = load(dir === 'tricolor/' ? 'ball_normal.webp' : 'ball_normal.jpg')   /* 12-07 省流量：黃藍球、旋風球的法線改 JPEG 4:4:4 q95（1.1→0.78 MB、3.2→1.6 MB，平均差約 1 度看不出來）；舊 .webp 留著給還沒更新的網頁 */, roughnessMap = load('ball_rough.jpg');
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, normalMap, roughnessMap };
}

// hot＝輪到你打、可以碰球時微微發亮
export function makeBallMaterial(textures, hot = false) {
  const m = new THREE.MeshStandardMaterial({ ...textures, roughness: 0.8, envMapIntensity: 0.3, ...(hot ? { emissive: '#FFFFFF', emissiveMap: textures.map, emissiveIntensity: LIGHT.glow } : {}) });
  if (hot) m.defines.BALL_HOT = '';
  if (textures.normalMap?.userData.vFlip) m.normalScale.set(1, -1);   // 貼圖座標上下翻了（loadBallTex）：法線的上下也反過來，凹縫才不會變凸
  m.userData.env = m.envMapIntensity; m.userData.envSet = true;   // 球車上的球也用這份材質：擺設備時（inkify）不要再改它的環境反射
  m.onBeforeCompile = ballShader;
  const ns = m.normalScale.clone(); onShade((on) => m.normalScale.copy(ns).multiplyScalar(on ? NEW.bump : 1));
  m.customProgramCacheKey = () => 'ball-look';
  return m;
}
