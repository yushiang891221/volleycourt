# 動捕移動資料（assets/anim/loco.json）

來源：Mixamo（Soccer Game Pack、Locomotion Pack、Female Locomotion Pack、單支動作 Volley Extras），
原始 FBX 放在 `D:\開排球場\volleygame\素材\mixamo\原始下載`（不進 repo）。

1. 轉每支動作（Blender 背景、限 4 核、低優先權）：
   `blender -b --factory-startup -t 4 --python tools/mocap/bake.py -- <bake 資料夾> <fbx ...>`
2. 挑移動要用的、壓成遊戲格式：
   `python -I tools/mocap/pack.py <bake 資料夾> assets/anim/loco.json`
3. 改了 loco.json 要把 js/avatar-mocap.js 裡 `loco.json?v=` 加 1（sw.js 會照版本號存在玩家裝置）。

遊戲端：js/avatar-mocap.js（一般姿勢移動時套動捕；接球預備、蹲低、碰球、跳躍仍用程式姿勢）。
