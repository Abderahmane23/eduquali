import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  Raycaster,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'

import { fbm } from './bruit'

/**
 * La chute libre, en 3D (lot 3.6, 25/12).
 *
 * Demande du propriétaire : « l'élève choisit parmi les trois planètes
 * dessinées dans l'espace en 3D, puis une transition zoom sur la planète, et
 * enfin la balle en 3D avec un environnement vraiment custom » — en gardant
 * les meilleures performances.
 *
 * --- Ce qui garde le labo léger ---------------------------------------------
 *
 *   * aucune image : les astres, le ciel et les sols sont calculés au
 *     chargement (`bruit.ts`), en couleurs de sommets ;
 *   * peu d'objets : les arbres, les rochers et les barreaux de la tour sont
 *     des `InstancedMesh` (un seul appel de dessin chacun) ;
 *   * pas d'ombres portées : une tache sombre sous la bille suffit ;
 *   * une densité de pixels plafonnée à 1,5, et l'anticrénelage seulement
 *     sur un écran qui en a besoin ;
 *   * aucun dessin quand rien ne bouge, ni quand le labo est hors de l'écran
 *     ou l'onglet caché ;
 *   * three.js n'est téléchargé que par ce labo, à son ouverture.
 */
export type IdDAstre = 'terre' | 'lune' | 'mars'

type RVB = [number, number, number]
const rvb = (h: number): RVB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]
const meler = (a: RVB, b: RVB, t: number): RVB => {
  const k = Math.max(0, Math.min(1, t))
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}
const lisser = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/* --- Les astres, vus de l'espace ------------------------------------------ */

const ASTRES_3D: Record<IdDAstre, { rayon: number; x: number; y: number; inclinaison: number }> = {
  terre: { rayon: 1.25, x: -3.1, y: 0, inclinaison: 0.41 },
  lune: { rayon: 0.55, x: 0, y: 0.75, inclinaison: 0.1 },
  mars: { rayon: 0.85, x: 2.9, y: -0.2, inclinaison: 0.44 },
}

function couleurDeLAstre(id: IdDAstre, p: Vector3): RVB {
  const latitude = Math.abs(p.y)
  if (id === 'terre') {
    const n = fbm(p.x * 1.8 + 3, p.y * 1.8, p.z * 1.8, 5, 3)
    if (latitude > 0.86 + (n - 0.5) * 0.1) return rvb(0xf4f8fb)
    if (n < 0.52) return meler(rvb(0x163f78), rvb(0x2f86c8), (n - 0.3) / 0.22)
    const m = fbm(p.x * 4, p.y * 4, p.z * 4, 3, 11)
    if (n > 0.66) return meler(rvb(0x8b7b62), rvb(0xd8d2c4), (n - 0.66) / 0.12)
    return meler(rvb(0x2f7d3c), rvb(0x9b7a45), m * 1.3 - 0.3 + latitude * 0.3)
  }
  if (id === 'lune') {
    const n = fbm(p.x * 2.2, p.y * 2.2, p.z * 2.2, 4, 5)
    const cratere = fbm(p.x * 7, p.y * 7, p.z * 7, 2, 9)
    const base = meler(rvb(0x76767c), rvb(0xcfcfd2), n)
    return cratere > 0.68 ? meler(base, rvb(0x55555b), (cratere - 0.68) * 4) : base
  }
  const n = fbm(p.x * 2 + 7, p.y * 2, p.z * 2, 5, 21)
  if (latitude > 0.9) return rvb(0xf1e7dc)
  const sombre = fbm(p.x * 3, p.y * 3, p.z * 3, 3, 33)
  const base = meler(rvb(0xa9472a), rvb(0xe0955a), n)
  return sombre < 0.36 ? meler(base, rvb(0x5e2717), (0.36 - sombre) * 4) : base
}

function geometrieDAstre(id: IdDAstre, rayon: number, detail: number): BufferGeometry {
  const geo = new IcosahedronGeometry(rayon, detail)
  const position = geo.getAttribute('position')
  const couleurs: number[] = []
  const p = new Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).normalize()
    const [r, v, b] = couleurDeLAstre(id, p)
    couleurs.push(r, v, b)
    // Un peu de relief sur la Lune et sur Mars : la lumière rasante le révèle.
    if (id !== 'terre') {
      const relief = 1 + (fbm(p.x * 5, p.y * 5, p.z * 5, 3, 41) - 0.5) * 0.05
      position.setXYZ(i, p.x * rayon * relief, p.y * rayon * relief, p.z * rayon * relief)
    }
  }
  geo.setAttribute('color', new Float32BufferAttribute(couleurs, 3))
  geo.computeVertexNormals()
  return geo
}

function astre(id: IdDAstre, rayon: number, detail = 5): Group {
  const groupe = new Group()
  const corps = new Mesh(
    geometrieDAstre(id, rayon, detail),
    new MeshStandardMaterial({ vertexColors: true, roughness: id === 'terre' ? 0.7 : 0.95, metalness: 0 }),
  )
  corps.userData.astre = id
  groupe.add(corps)
  if (id === 'terre' || id === 'mars') {
    // L'atmosphère : un halo, dessiné par l'arrière.
    const halo = new Mesh(
      new SphereGeometry(rayon * 1.07, 40, 24),
      new MeshBasicMaterial({
        color: id === 'terre' ? 0x6fb2ff : 0xffb27a,
        transparent: true,
        opacity: id === 'terre' ? 0.22 : 0.12,
        side: BackSide,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    )
    groupe.add(halo)
  }
  return groupe
}

function etoiles(nombre: number, rayon: number, graine = 1): Points {
  const positions: number[] = []
  let s = graine * 9301
  const hasard = () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
  for (let i = 0; i < nombre; i++) {
    const u = hasard() * 2 - 1
    const theta = hasard() * Math.PI * 2
    const r = Math.sqrt(1 - u * u)
    positions.push(r * Math.cos(theta) * rayon, u * rayon, r * Math.sin(theta) * rayon)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  return new Points(geo, new PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false }))
}

/* --- Les sols : un décor par astre ------------------------------------------ */

interface Decor {
  ciel: [number, number]
  sol: [number, number]
  brouillard: number | null
  soleil: number
  ambiance: [number, number]
  relief: number
  bille: number
}

const DECORS: Record<IdDAstre, Decor> = {
  terre: { ciel: [0x3d8fd8, 0xd6ecf8], sol: [0x3d7f34, 0x86ad4c], brouillard: 0xd6ecf8, soleil: 0xfff0d2, ambiance: [0xcfe6ff, 0x4b5b2d], relief: 9, bille: 0x3a2fc9 },
  lune: { ciel: [0x000004, 0x0a0a14], sol: [0x6f6f75, 0xb4b4b8], brouillard: null, soleil: 0xffffff, ambiance: [0x3a3a48, 0x18181c], relief: 3, bille: 0x3a2fc9 },
  mars: { ciel: [0xb9774a, 0xe9c49b], sol: [0x9c4226, 0xcf7a45], brouillard: 0xe2b28a, soleil: 0xffe1bd, ambiance: [0xf2caa2, 0x5a2a1a], relief: 6, bille: 0x3a2fc9 },
}

function ciel(haut: number, horizon: number): Mesh {
  const geo = new SphereGeometry(420, 32, 16)
  const position = geo.getAttribute('position')
  const couleurs: number[] = []
  const a = rvb(haut), b = rvb(horizon)
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / 420
    const [r, v, bl] = meler(b, a, Math.pow(Math.max(0, y), 0.6))
    couleurs.push(r, v, bl)
  }
  geo.setAttribute('color', new Float32BufferAttribute(couleurs, 3))
  return new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, depthWrite: false, fog: false }))
}

function sol(id: IdDAstre, decor: Decor): Mesh {
  const geo = new PlaneGeometry(260, 260, 80, 80)
  geo.rotateX(-Math.PI / 2)
  const position = geo.getAttribute('position')
  const couleurs: number[] = []
  const bas = rvb(decor.sol[0]), haut = rvb(decor.sol[1])
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i)
    const d = Math.hypot(x, z)
    // Plat autour de la tour, du relief au loin.
    const loin = lisser(7, 40, d)
    let y = (fbm(x * 0.025 + 11, 0, z * 0.025, 4, 3) - 0.45) * decor.relief * 2 * loin
    if (id === 'lune') {
      // Des cratères : des cuvettes au bord relevé.
      for (const [cx, cz, r] of [[-22, -30, 9], [30, -45, 14], [-48, 10, 11], [18, 26, 6], [55, 30, 10]] as const) {
        const dc = Math.hypot(x - cx, z - cz) / r
        if (dc < 1.4) y += (dc < 1 ? -(1 - dc * dc) * r * 0.35 : (1.4 - dc) * r * 0.25) * loin
      }
    }
    position.setY(i, y)
    const grain = fbm(x * 0.2, 1, z * 0.2, 2, 7)
    const [r, v, b] = meler(bas, haut, grain * 0.8 + (y / (decor.relief + 1)) * 0.25)
    couleurs.push(r, v, b)
  }
  geo.setAttribute('color', new Float32BufferAttribute(couleurs, 3))
  geo.computeVertexNormals()
  // Des facettes : l'aspect « maquette », et des triangles qu'on ne lisse pas.
  return new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true }))
}

function instances(geo: BufferGeometry, matiere: Material, places: { x: number; z: number; s: number; r: number }[], y: (s: number) => number): InstancedMesh {
  const groupe = new InstancedMesh(geo, matiere, places.length)
  const m = new Matrix4(), q = new Quaternion(), e = new Vector3(), p = new Vector3()
  places.forEach((pl, i) => {
    q.setFromAxisAngle(new Vector3(0, 1, 0), pl.r)
    m.compose(p.set(pl.x, y(pl.s), pl.z), q, e.set(pl.s, pl.s, pl.s))
    groupe.setMatrixAt(i, m)
  })
  return groupe
}

function placesAuHasard(nombre: number, min: number, max: number, graine: number) {
  let s = graine
  const h = () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
  return Array.from({ length: nombre }, () => {
    const angle = h() * Math.PI * 2
    const d = min + h() * (max - min)
    return { x: Math.cos(angle) * d, z: Math.sin(angle) * d, s: 0.7 + h() * 0.9, r: h() * Math.PI }
  })
}

function decorDe(id: IdDAstre): Object3D {
  const groupe = new Group()
  if (id === 'terre') {
    const places = placesAuHasard(26, 11, 70, 7)
    groupe.add(instances(new CylinderGeometry(0.16, 0.22, 1.3, 6), new MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1, flatShading: true }), places, (s) => 0.65 * s))
    groupe.add(instances(new ConeGeometry(1, 2.6, 7), new MeshStandardMaterial({ color: 0x2f6b35, roughness: 1, flatShading: true }), places, (s) => 2.4 * s))
  } else if (id === 'mars') {
    groupe.add(instances(new DodecahedronGeometry(1, 0), new MeshStandardMaterial({ color: 0x6e2c1a, roughness: 1, flatShading: true }), placesAuHasard(34, 6, 60, 13), (s) => 0.3 * s))
  } else {
    // Sur la Lune : la Terre se lève, et les étoiles restent visibles.
    const terre = astre('terre', 9, 4)
    terre.position.set(-150, 85, -120)
    groupe.add(terre)
    groupe.add(instances(new DodecahedronGeometry(1, 0), new MeshStandardMaterial({ color: 0x8a8a90, roughness: 1, flatShading: true }), placesAuHasard(20, 6, 50, 29), (s) => 0.2 * s))
  }
  return groupe
}

/* --- La tour, ses graduations, la bille ------------------------------------ */

function etiquette(texte: string): Sprite {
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

function tache(): Mesh {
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

/* --- La scène ------------------------------------------------------------ */

export interface OptionsDeScene {
  /** Le système demande moins de mouvement : ni rotation, ni zoom, ni descente. */
  reduit: boolean
  onChoisir: (astre: IdDAstre) => void
  /** Le fondu entre l'espace et la surface, dessiné par la page (une `div`). */
  onFondu: (visible: boolean) => void
}

export interface SceneDeChute {
  espace(): void
  allerSur(astre: IdDAstre, hauteur: number): Promise<void>
  regler(hauteur: number): void
  bille(parcouru: number): void
  impact(g: number, duree: number): void
  detruire(): void
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

export function creerScene(toile: HTMLCanvasElement, options: OptionsDeScene): SceneDeChute {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  const rendu = new WebGLRenderer({ canvas: toile, antialias: dpr <= 1, powerPreference: 'default' })
  rendu.setPixelRatio(dpr)
  rendu.outputColorSpace = SRGBColorSpace
  rendu.toneMapping = ACESFilmicToneMapping
  const camera = new PerspectiveCamera(45, 1, 0.1, 1200)

  /* L'espace : trois astres sur un champ d'étoiles. */
  const espace = new Scene()
  espace.background = new Color(0x05051a)
  espace.add(etoiles(900, 300, 3))
  espace.add(new AmbientLight(0x404060, 0.9))
  const soleil = new DirectionalLight(0xfff3e0, 2.4)
  soleil.position.set(-6, 3, 6)
  espace.add(soleil)
  const astres = new Map<IdDAstre, Group>()
  for (const id of ['terre', 'lune', 'mars'] as IdDAstre[]) {
    const a = astre(id, ASTRES_3D[id].rayon)
    a.rotation.z = ASTRES_3D[id].inclinaison
    a.position.set(ASTRES_3D[id].x, ASTRES_3D[id].y, 0)
    espace.add(a)
    astres.set(id, a)
  }

  /* La surface : reconstruite à chaque astre choisi. */
  let surface: Scene | null = null
  let astreDeSurface: IdDAstre | null = null
  let hauteur = 20
  let tour: Group | null = null
  const boule = new Mesh(new SphereGeometry(1, 32, 18), new MeshStandardMaterial({ color: DECORS.terre.bille, roughness: 0.32, metalness: 0.15, emissive: 0x120d55, emissiveIntensity: 0.4 }))
  const ombre = tache()
  const poussiere = new Points(new BufferGeometry(), new PointsMaterial({ size: 0.35, transparent: true, opacity: 0.9, depthWrite: false }))
  let grains: { p: Vector3; v: Vector3 }[] = []
  let poussiereFin = 0
  let gPoussiere = 9.8

  let scene: Scene = espace
  let phase: 'espace' | 'zoom' | 'surface' = 'espace'
  let sale = true
  let visible = true
  let tween: { de: Vector3; vers: Vector3; viseDe: Vector3; viseVers: Vector3; debut: number; duree: number; ease: (t: number) => number; fin: () => void } | null = null
  const vise = new Vector3()

  const rayonDeLaBille = () => Math.max(0.35, hauteur * 0.018)
  const cadrage = () => {
    const d = hauteur * 1.15 + 8
    return { camera: new Vector3(d * 0.55, hauteur * 0.55 + 2, d), vise: new Vector3(0.8, hauteur * 0.45, 0) }
  }

  function construireTour(h: number) {
    if (!surface) return
    if (tour) {
      surface.remove(tour)
      jeter(tour)
    }
    tour = new Group()
    const metal = new MeshStandardMaterial({ color: 0xd8dbe6, metalness: 0.55, roughness: 0.42 })
    for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) {
      const poteau = new Mesh(new BoxGeometry(0.12, h, 0.12), metal)
      poteau.position.set(x + 2.2, h / 2, z)
      tour.add(poteau)
    }
    const etages = Math.max(1, Math.floor(h / 4))
    const barreaux = new InstancedMesh(new BoxGeometry(1.32, 0.07, 0.07), metal, etages * 2)
    const m = new Matrix4()
    for (let k = 0; k < etages; k++) {
      const y = ((k + 1) * h) / (etages + 1)
      m.makeTranslation(2.2, y, -0.6)
      barreaux.setMatrixAt(k * 2, m)
      m.makeTranslation(2.2, y, 0.6)
      barreaux.setMatrixAt(k * 2 + 1, m)
    }
    tour.add(barreaux)
    // Le bras : la bille est lâchée de son bout, à côté de la tour, sans rien heurter.
    const r = rayonDeLaBille()
    const bras = new Mesh(new BoxGeometry(2.6, 0.14, 0.28), metal)
    bras.position.set(1.3, h + 2 * r + 0.16, 0)
    tour.add(bras)
    const pince = new Mesh(new BoxGeometry(0.1, 0.3, 0.1), metal)
    pince.position.set(0, h + 2 * r + 0.02, 0)
    tour.add(pince)
    // Les graduations : 0, 1/4, 1/2, 3/4 et la hauteur.
    const echelle = Math.max(1.2, h * 0.06)
    for (const k of [0, 0.25, 0.5, 0.75, 1]) {
      const e = etiquette(`${Math.round(h * k * 10) / 10} m`.replace('.', ','))
      e.scale.set(echelle * 2.6, echelle, 1)
      e.position.set(-1.8 - echelle, h * k + echelle * 0.2, 0)
      tour.add(e)
    }
    surface.add(tour)
  }

  function construireSurface(id: IdDAstre) {
    if (surface) jeter(surface, [boule, ombre, poussiere])
    const decor = DECORS[id]
    const s = new Scene()
    s.add(ciel(decor.ciel[0], decor.ciel[1]))
    if (decor.brouillard !== null) s.fog = new Fog(decor.brouillard, 60, 260)
    if (id === 'lune') s.add(etoiles(700, 380, 5))
    s.add(new HemisphereLight(decor.ambiance[0], decor.ambiance[1], id === 'lune' ? 0.6 : 1.1))
    const lumiere = new DirectionalLight(decor.soleil, id === 'lune' ? 3 : 2.2)
    lumiere.position.set(30, 50, 20)
    s.add(lumiere)
    s.add(sol(id, decor))
    s.add(decorDe(id))
    ;(poussiere.material as PointsMaterial).color.setHex(decor.sol[1])
    s.add(boule, ombre, poussiere)
    surface = s
    astreDeSurface = id
    construireTour(hauteur)
    poserLaBille(0)
  }

  function poserLaBille(parcouru: number) {
    const r = rayonDeLaBille()
    boule.scale.setScalar(r)
    const y = Math.max(r, hauteur - parcouru + r)
    boule.position.set(0, y, 0)
    const proche = 1 - Math.min(1, (y - r) / Math.max(1, hauteur))
    ombre.position.set(0, 0.03, 0)
    ombre.scale.setScalar(r * (2.2 + (1 - proche) * 2))
    ;(ombre.material as MeshBasicMaterial).opacity = 0.25 + proche * 0.7
    sale = true
  }

  /* Le dessin : seulement quand il le faut. */
  let image = 0
  let dernier = performance.now()
  function boucle(maintenant: number) {
    image = 0
    if (!visible) return
    const dt = Math.min(0.05, (maintenant - dernier) / 1000)
    dernier = maintenant
    let anime = false
    if (phase === 'espace' && !options.reduit) {
      for (const [id, a] of astres) a.rotation.y += dt * (id === 'lune' ? 0.05 : 0.12)
      anime = true
    }
    if (tween) {
      const t = Math.min(1, (maintenant - tween.debut) / tween.duree)
      const k = tween.ease(t)
      camera.position.lerpVectors(tween.de, tween.vers, k)
      vise.lerpVectors(tween.viseDe, tween.viseVers, k)
      camera.lookAt(vise)
      anime = true
      if (t >= 1) {
        const fin = tween.fin
        tween = null
        fin()
      }
    }
    if (grains.length && maintenant < poussiereFin) {
      const positions: number[] = []
      for (const g of grains) {
        g.v.y -= gPoussiere * dt
        g.p.addScaledVector(g.v, dt)
        if (g.p.y < 0.05) g.p.y = 0.05
        positions.push(g.p.x, g.p.y, g.p.z)
      }
      poussiere.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
      ;(poussiere.material as PointsMaterial).opacity = Math.max(0, (poussiereFin - maintenant) / 900)
      anime = true
    } else if (grains.length) {
      grains = []
      poussiere.visible = false
      sale = true
    }
    if (anime || sale) {
      rendu.render(scene, camera)
      sale = false
    }
    if (anime) image = requestAnimationFrame(boucle)
  }
  const reveiller = () => {
    sale = true
    if (!image && visible) {
      dernier = performance.now()
      image = requestAnimationFrame(boucle)
    }
  }

  /* La taille suit le cadre ; hors de l'écran ou onglet caché, on ne dessine rien. */
  const cadre = toile.parentElement ?? toile
  const taille = new ResizeObserver(() => {
    const w = Math.max(1, cadre.clientWidth)
    const h = Math.max(1, cadre.clientHeight)
    rendu.setSize(w, h, false)
    camera.aspect = w / h
    // Sur un téléphone en hauteur, les trois astres doivent tenir : on recule.
    if (phase === 'espace' && !tween) placerDansLEspace()
    camera.updateProjectionMatrix()
    reveiller()
  })
  taille.observe(cadre)
  const ecran = new IntersectionObserver(([e]) => {
    visible = Boolean(e?.isIntersecting) && document.visibilityState === 'visible'
    if (visible) reveiller()
  })
  ecran.observe(toile)
  const onglet = () => {
    visible = document.visibilityState === 'visible'
    if (visible) reveiller()
  }
  document.addEventListener('visibilitychange', onglet)

  function placerDansLEspace() {
    // Les trois astres tiennent en largeur (≈ 8,6 unités) : on recule sur un cadre étroit.
    const recul = Math.max(9.5, 10.6 / Math.max(0.4, camera.aspect))
    camera.position.set(0, 0.6, recul)
    // Le bandeau « Où lâcher la bille ? » couvre le bas du cadre : les astres montent au-dessus.
    vise.set(0, camera.aspect < 1.6 ? -1.5 : -0.7, 0)
    camera.lookAt(vise)
  }

  /* Toucher un astre le choisit. */
  const viseur = new Raycaster()
  const pointeur = new Vector2()
  const corps = [...astres.values()].map((a) => a.children[0]!)
  const astreSous = (ev: PointerEvent): IdDAstre | null => {
    const r = toile.getBoundingClientRect()
    pointeur.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1)
    viseur.setFromCamera(pointeur, camera)
    const touche = viseur.intersectObjects(corps, false)[0]
    return (touche?.object.userData.astre as IdDAstre | undefined) ?? null
  }
  const survol = (ev: PointerEvent) => {
    if (phase !== 'espace') return
    toile.style.cursor = astreSous(ev) ? 'pointer' : 'default'
  }
  const toucher = (ev: PointerEvent) => {
    if (phase !== 'espace') return
    const id = astreSous(ev)
    if (id) options.onChoisir(id)
  }
  toile.addEventListener('pointermove', survol)
  toile.addEventListener('pointerup', toucher)

  function jeter(objet: Object3D, garder: Object3D[] = []) {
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

  placerDansLEspace()
  reveiller()

  return {
    espace() {
      tween = null
      phase = 'espace'
      scene = espace
      toile.style.cursor = 'default'
      placerDansLEspace()
      camera.updateProjectionMatrix()
      reveiller()
    },

    allerSur(id, h) {
      hauteur = h
      const atterrir = () =>
        new Promise<void>((fini) => {
          if (astreDeSurface !== id || !surface) construireSurface(id)
          else {
            construireTour(hauteur)
            poserLaBille(0)
          }
          scene = surface!
          phase = 'surface'
          toile.style.cursor = 'default'
          const { camera: arrivee, vise: cible } = cadrage()
          options.onFondu(false)
          if (options.reduit) {
            camera.position.copy(arrivee)
            camera.lookAt(cible)
            reveiller()
            fini()
            return
          }
          // La descente : de haut dans le ciel jusqu'au pied de la tour.
          const depart = arrivee.clone().add(new Vector3(-arrivee.x * 0.6, hauteur * 1.6 + 30, -arrivee.z * 0.3))
          camera.position.copy(depart)
          tween = { de: depart, vers: arrivee, viseDe: cible.clone().add(new Vector3(0, -hauteur * 0.3, 0)), viseVers: cible, debut: performance.now(), duree: 1600, ease: easeOut, fin: fini }
          reveiller()
        })
      if (options.reduit || phase !== 'espace') {
        if (phase === 'surface' && !options.reduit) {
          // D'un astre à l'autre depuis la surface : un fondu, puis la descente.
          options.onFondu(true)
          return new Promise((fini) => window.setTimeout(() => void atterrir().then(fini), 320))
        }
        return atterrir()
      }
      // Le zoom : la caméra fonce sur l'astre, qui remplit l'écran, puis le fondu.
      phase = 'zoom'
      const a = astres.get(id)!
      const centre = a.position.clone()
      const vers = centre.clone().add(new Vector3(0.2, 0.15, ASTRES_3D[id].rayon * 1.25))
      return new Promise((fini) => {
        tween = {
          de: camera.position.clone(),
          vers,
          viseDe: vise.clone(),
          viseVers: centre,
          debut: performance.now(),
          duree: 1500,
          ease: easeInOut,
          fin: () => {
            options.onFondu(true)
            window.setTimeout(() => void atterrir().then(fini), 300)
          },
        }
        reveiller()
      })
    },

    regler(h) {
      hauteur = h
      if (phase !== 'surface') return
      construireTour(h)
      poserLaBille(0)
      const { camera: arrivee, vise: cible } = cadrage()
      tween = options.reduit
        ? null
        : { de: camera.position.clone(), vers: arrivee, viseDe: vise.clone(), viseVers: cible, debut: performance.now(), duree: 700, ease: easeInOut, fin: () => undefined }
      if (options.reduit) {
        camera.position.copy(arrivee)
        camera.lookAt(cible)
      }
      reveiller()
    },

    bille(parcouru) {
      if (phase !== 'surface') return
      poserLaBille(parcouru)
      reveiller()
    },

    impact(g, duree) {
      if (phase !== 'surface' || options.reduit) return
      const r = rayonDeLaBille()
      gPoussiere = g * 0.6
      // Plus la pesanteur est faible, plus la poussière monte haut et retombe lentement.
      grains = Array.from({ length: 48 }, (_, k) => {
        const angle = (k / 48) * Math.PI * 2
        const vitesse = 1.5 + (k % 5) * 0.5
        return {
          p: new Vector3(Math.cos(angle) * r, 0.1, Math.sin(angle) * r),
          v: new Vector3(Math.cos(angle) * vitesse, 2 + (k % 3) * 1.2, Math.sin(angle) * vitesse),
        }
      })
      ;(poussiere.material as PointsMaterial).size = Math.max(0.2, r * 0.5)
      poussiere.visible = true
      poussiereFin = performance.now() + duree * 1000
      reveiller()
    },

    detruire() {
      cancelAnimationFrame(image)
      taille.disconnect()
      ecran.disconnect()
      document.removeEventListener('visibilitychange', onglet)
      toile.removeEventListener('pointermove', survol)
      toile.removeEventListener('pointerup', toucher)
      jeter(espace)
      if (surface) jeter(surface)
      rendu.dispose()
    },
  }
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
