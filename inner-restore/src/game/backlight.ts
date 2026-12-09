// 場面の逆光（映像の第2ラウンド⑤）：カメラの向こう側・少し上から、霧の色を明るくした光を当てる。
//   細胞・柱・主人公の輪郭のふちが光り、背景から浮き上がって奥行きが出る（映画の「逆光・リムライト」）。
//   霧の色に合わせるので、場面ごとの色の雰囲気はそのまま。画面版と VR 版で共用
import * as THREE from 'three/webgpu';
const UP = new THREE.Vector3(0, 1, 0), SIDE = THREE.MathUtils.degToRad(50);
export class BackLight {
  light: THREE.DirectionalLight; private dir = new THREE.Vector3(); private c = new THREE.Color();
  constructor(private scene: THREE.Scene, private strength = 0.85) {
    this.light = new THREE.DirectionalLight(0xffffff, 0); scene.add(this.light, this.light.target);
  }
  /** focus：見ている中心（主人公など） */
  update(camera: THREE.Camera, focus: THREE.Vector3) {
    camera.getWorldDirection(this.dir); this.dir.y = 0; if (this.dir.lengthSq() < 1e-6) this.dir.set(0, 0, -1); this.dir.normalize();
    // カメラから見て向こう側（奥）・やや上に光源を置き、こちら向きに照らす
    // 映像（2026-12-09）：真向かいから当てると、つやのある床（血管・心臓・脳・腸など）に照り返しが一本の白い帯になって手前まで伸び、
    //   どの区域も同じ見た目になっていた。光を横へ 50° ずらし、照り返しを画面の外へ逃がす（ふちが光る効果は、斜め後ろからでも残る）
    this.dir.applyAxisAngle(UP, SIDE);
    this.light.position.copy(focus).addScaledVector(this.dir, 40); this.light.position.y += 10;   // 低めの角度：ふちが光りやすく、床の照り返しの点は奥へ逃げる
    this.light.target.position.copy(focus); this.light.target.updateMatrixWorld();
    const fog = this.scene.fog as THREE.FogExp2 | null;
    this.c.copy(fog ? fog.color : new THREE.Color(0x9a8a80)).lerp(new THREE.Color(0xfff6ee), 0.45);
    this.light.color.copy(this.c); this.light.intensity = this.strength;
  }
}
