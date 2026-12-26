import {
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
  Vector3,
} from 'three'

/**
 * Les pièces communes des labos en 3D (lot 3.8, 26/12) : ce que la chute
 * libre a inventé, et que le projectile reprend. Rien ici ne charge d'image :
 * le ciel est en couleurs de sommets, les étiquettes sont écrites dans une
 * toile au moment de les poser.
 */
export type RVB = [number, number, number]
export const rvb = (h: number): RVB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]
export const meler = (a: RVB, b: RVB, t: number): RVB => {
  const k = Math.max(0, Math.min(1, t))
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}
export const lisser = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

/** Le ciel : une sphère vue de l'intérieur, du bleu du zénith au pâle de l'horizon. */
export function ciel(haut: number, horizon: number, rayon = 420): Mesh {
  const geo = new SphereGeometry(rayon, 32, 16)
  const position = geo.getAttribute('position')
  const couleurs: number[] = []
  const a = rvb(haut), b = rvb(horizon)
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / rayon
    const [r, v, bl] = meler(b, a, Math.pow(Math.max(0, y), 0.6))
    couleurs.push(r, v, bl)
  }
  geo.setAttribute('color', new Float32BufferAttribute(couleurs, 3))
  return new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, depthWrite: false, fog: false }))
}

/** Beaucoup d'objets identiques en un seul appel de dessin. */
export function instances(geo: BufferGeometry, matiere: Material, places: { x: number; z: number; s: number; r: number }[], y: (s: number) => number): InstancedMesh {
  const groupe = new InstancedMesh(geo, matiere, places.length)
  const m = new Matrix4(), q = new Quaternion(), e = new Vector3(), p = new Vector3()
  places.forEach((pl, i) => {
    q.setFromAxisAngle(new Vector3(0, 1, 0), pl.r)
    m.compose(p.set(pl.x, y(pl.s), pl.z), q, e.set(pl.s, pl.s, pl.s))
    groupe.setMatrixAt(i, m)
  })
  return groupe
}

/** Des places tirées au hasard dans un anneau, toujours les mêmes pour une graine. */
export function placesAuHasard(nombre: number, min: number, max: number, graine: number, centre: { x: number; z: number } = { x: 0, z: 0 }) {
  let s = graine
  const h = () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
  return Array.from({ length: nombre }, () => {
    const angle = h() * Math.PI * 2
    const d = min + h() * (max - min)
    return { x: centre.x + Math.cos(angle) * d, z: centre.z + Math.sin(angle) * d, s: 0.7 + h() * 0.9, r: h() * Math.PI }
  })
}

/** Une étiquette blanche sur un ovale sombre, toujours face à la caméra. */
export function etiquette(texte: string): Sprite {
  const toile = document.createElement('canvas')
  toile.width = 256
  toile.height = 96
  const c = toile.getContext('2d')!
  // Un ovale à la main : `roundRect` manque aux Android d'avant 2022.
  c.fillStyle = 'rgba(31, 27, 58, 0.82)'
  c.beginPath()
  c.moveTo(40, 16)
  c.arcTo(248, 16, 248, 80, 32)
  c.arcTo(248, 80, 8, 80, 32)
  c.arcTo(8, 80, 8, 16, 32)
  c.arcTo(8, 16, 248, 16, 32)
  c.closePath()
  c.fill()
  c.fillStyle = '#ffffff'
  c.font = '700 40px system-ui, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(texte, 128, 50)
  const texture = new CanvasTexture(toile)
  texture.colorSpace = SRGBColorSpace
  const sprite = new Sprite(new SpriteMaterial({ map: texture, depthTest: false, transparent: true }))
  sprite.renderOrder = 10
  return sprite
}

/** Une tache sombre et floue : l'ombre d'un objet, sans ombres portées. */
export function tache(): Mesh {
  const toile = document.createElement('canvas')
  toile.width = toile.height = 64
  const c = toile.getContext('2d')!
  const degrade = c.createRadialGradient(32, 32, 2, 32, 32, 32)
  degrade.addColorStop(0, 'rgba(0,0,0,0.55)')
  degrade.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = degrade
  c.fillRect(0, 0, 64, 64)
  const plan = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: new CanvasTexture(toile), transparent: true, depthWrite: false }))
  plan.rotation.x = -Math.PI / 2
  plan.position.y = 0.03
  return plan
}

/** Rend à la carte graphique tout ce qu'un objet occupe (formes, matières, textures). */
export function jeter(objet: Object3D, garder: Object3D[] = []) {
  objet.traverse((o) => {
    if (garder.includes(o)) return
    const m = o as Mesh
    m.geometry?.dispose()
    const matieres = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
    for (const mat of matieres) {
      const carte = (mat as MeshBasicMaterial).map as Texture | null | undefined
      carte?.dispose()
      mat.dispose()
    }
  })
}

/** Le navigateur sait-il dessiner en 3D ? Sans WebGL, le labo garde son dessin à plat. */
export function sait3D(): boolean {
  try {
    const toile = document.createElement('canvas')
    return Boolean(toile.getContext('webgl2') ?? toile.getContext('webgl'))
  } catch {
    return false
  }
}
