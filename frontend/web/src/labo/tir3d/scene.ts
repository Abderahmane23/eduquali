import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  RingGeometry,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
} from 'three'

import { fbm } from '../chute3d/bruit'
import { dureeDuVol, G, position, type EtatProjectile } from '../labos/projectile.regles'
import { creerMoteur } from '../monde3d/moteur'
import { ciel, easeInOut, etiquette, instances, jeter, lisser, meler, placesAuHasard, rvb, tache } from '../monde3d/pieces'

/**
 * Le tir du projectile, en 3D (lot 3.8, 26/12).
 *
 * Un stade : le ballon part du point de but, et les bandes de tonte de la
 * pelouse font dix mètres chacune — une règle qu'on lit sans y penser. On
 * vise (la flèche montre l'angle), on tire : la caméra suit le ballon, puis
 * recule pour montrer tout l'arc, et un fanion dit la portée.
 *
 * Le même poids que la chute libre : aucune image, des `InstancedMesh` pour
 * tout ce qui se répète (bandes, traits, spectateurs, arbres, points de la
 * trace), et le moteur commun qui ne dessine que quand quelque chose bouge.
 * La physique reste celle du labo (`projectile.regles`) : la scène ne fait
 * que la montrer.
 */

/** Le ballon est grossi (un vrai fait 11 cm de rayon) : il doit se voir de loin. */
const BALLON = 0.9
const POINTS_DE_TRACE = 40

/* --- Le stade -------------------------------------------------------------- */

function pelouse(): Group {
  const groupe = new Group()
  // Les bandes de tonte : dix mètres chacune, de −10 à 110 m.
  const bande = new PlaneGeometry(10, 84)
  bande.rotateX(-Math.PI / 2)
  const bandes = new InstancedMesh(bande, new MeshStandardMaterial({ roughness: 1, metalness: 0 }), 12)
  const m = new Matrix4()
  const clair = new Color(0x5f9e3c), fonce = new Color(0x4c8a32)
  for (let k = 0; k < 12; k++) {
    m.makeTranslation(-5 + k * 10, 0.02, 0)
    bandes.setMatrixAt(k, m)
    bandes.setColorAt(k, k % 2 ? fonce : clair)
  }
  groupe.add(bandes)

  // Les traits blancs : le terrain réglementaire, de −6 à 106 m.
  const traits: [number, number, number, number][] = [
    [-6, -34, 106, -34], [-6, 34, 106, 34], [-6, -34, -6, 34], [106, -34, 106, 34], [50, -34, 50, 34],
    // Les surfaces de réparation et de but, aux deux bouts.
    [-6, -20.16, 10.5, -20.16], [-6, 20.16, 10.5, 20.16], [10.5, -20.16, 10.5, 20.16],
    [-6, -9.16, -0.5, -9.16], [-6, 9.16, -0.5, 9.16], [-0.5, -9.16, -0.5, 9.16],
    [89.5, -20.16, 106, -20.16], [89.5, 20.16, 106, 20.16], [89.5, -20.16, 89.5, 20.16],
    [100.5, -9.16, 106, -9.16], [100.5, 9.16, 106, 9.16], [100.5, -9.16, 100.5, 9.16],
  ]
  const craie = new MeshBasicMaterial({ color: 0xf4f4f0 })
  const lignes = new InstancedMesh(new BoxGeometry(1, 1, 1), craie, traits.length)
  const q = new Quaternion(), p = new Vector3(), e = new Vector3()
  traits.forEach(([x1, z1, x2, z2], i) => {
    const long = Math.hypot(x2 - x1, z2 - z1)
    const enX = Math.abs(x2 - x1) > Math.abs(z2 - z1)
    m.compose(p.set((x1 + x2) / 2, 0.04, (z1 + z2) / 2), q.identity(), enX ? e.set(long, 0.02, 0.14) : e.set(0.14, 0.02, long))
    lignes.setMatrixAt(i, m)
  })
  groupe.add(lignes)
  const rond = new Mesh(new RingGeometry(9.08, 9.22, 64), craie)
  rond.rotation.x = -Math.PI / 2
  rond.position.set(50, 0.045, 0)
  const point = new Mesh(new CircleGeometry(0.3, 16), craie)
  point.rotation.x = -Math.PI / 2
  point.position.set(50, 0.045, 0)
  groupe.add(rond, point)

  // Les buts, et leurs filets en mailles.
  const blanc = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
  const filet = new MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.45 })
  for (const [x, sens] of [[-6, -1], [106, 1]] as const) {
    for (const z of [-3.66, 3.66]) {
      const montant = new Mesh(new CylinderGeometry(0.08, 0.08, 2.44, 8), blanc)
      montant.position.set(x, 1.22, z)
      groupe.add(montant)
    }
    const barre = new Mesh(new CylinderGeometry(0.08, 0.08, 7.32, 8), blanc)
    barre.rotation.x = Math.PI / 2
    barre.position.set(x, 2.44, 0)
    const mailles = new Mesh(new BoxGeometry(2, 2.44, 7.32, 4, 6, 14), filet)
    mailles.position.set(x + sens, 1.22, 0)
    groupe.add(barre, mailles)
  }
  return groupe
}

/** Le sol autour du stade : plat près du terrain, des collines au loin. */
function campagne(): Mesh {
  const geo = new PlaneGeometry(800, 600, 100, 75)
  geo.rotateX(-Math.PI / 2)
  geo.translate(50, 0, 0)
  const position = geo.getAttribute('position')
  const couleurs: number[] = []
  const bas = rvb(0x3d7f34), haut = rvb(0x86ad4c)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i)
    const horsDuStade = Math.max(Math.abs(x - 50) - 80, Math.abs(z) - 75, 0)
    const loin = lisser(0, 70, horsDuStade)
    const y = -0.05 + fbm(x * 0.012 + 3, 0, z * 0.012, 4, 9) * 28 * loin
    position.setY(i, y)
    const [r, v, b] = meler(bas, haut, fbm(x * 0.05, 2, z * 0.05, 2, 5) * 0.7 + loin * 0.2)
    couleurs.push(r, v, b)
  }
  geo.setAttribute('color', new Float32BufferAttribute(couleurs, 3))
  geo.computeVertexNormals()
  return new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true }))
}

/** La tribune d'en face : cinq gradins, un toit, et du monde. */
function tribune(): Group {
  const groupe = new Group()
  const beton = new MeshStandardMaterial({ color: 0xb9bccb, roughness: 0.9 })
  for (let k = 0; k < 5; k++) {
    const gradin = new Mesh(new BoxGeometry(124, (k + 1) * 1.6, 3.6), beton)
    gradin.position.set(50, (k + 1) * 0.8, -43.8 - k * 3.6)
    groupe.add(gradin)
  }
  const mur = new Mesh(new BoxGeometry(124, 11, 0.6), beton)
  mur.position.set(50, 5.5, -62.3)
  const toit = new Mesh(new BoxGeometry(126, 0.4, 18), new MeshStandardMaterial({ color: 0xe8e8ee, roughness: 0.6 }))
  toit.position.set(50, 11.2, -53.5)
  groupe.add(mur, toit)

  // Les spectateurs : un seul appel de dessin pour quelques centaines de personnes.
  const teintes = [0x3a2fc9, 0xffe066, 0xffffff, 0x1f7a4d, 0xe0633a, 0x2c2c3a, 0x3d8fd8].map((h) => new Color(h))
  let s = 17
  const hasard = () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
  const places: { x: number; y: number; z: number; c: Color }[] = []
  for (let k = 0; k < 5; k++) {
    for (let x = -10; x <= 110; x += 1.1) {
      if (hasard() < 0.3) continue
      places.push({ x: x + hasard() * 0.3, y: (k + 1) * 1.6 + 0.45, z: -43.8 - k * 3.6 + (hasard() - 0.5), c: teintes[Math.floor(hasard() * teintes.length)]! })
    }
  }
  const foule = new InstancedMesh(new BoxGeometry(0.7, 0.9, 0.55), new MeshStandardMaterial({ roughness: 0.8 }), places.length)
  const m = new Matrix4()
  places.forEach((pl, i) => {
    m.makeTranslation(pl.x, pl.y, pl.z)
    foule.setMatrixAt(i, m)
    foule.setColorAt(i, pl.c)
  })
  groupe.add(foule)

  // Les projecteurs, aux quatre coins.
  const mat = new MeshStandardMaterial({ color: 0x9aa0b4, metalness: 0.5, roughness: 0.5 })
  const lampe = new MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6d8, emissiveIntensity: 0.9 })
  for (const x of [-18, 118]) {
    for (const z of [-50, 48]) {
      const poteau = new Mesh(new CylinderGeometry(0.3, 0.45, 30, 8), mat)
      poteau.position.set(x, 15, z)
      const tete = new Mesh(new BoxGeometry(4, 2, 0.8), lampe)
      tete.position.set(x, 30.5, z)
      tete.lookAt(50, 0, 0)
      groupe.add(poteau, tete)
    }
  }

  // Des arbres au-delà du stade.
  const arbres = placesAuHasard(46, 120, 230, 11, { x: 50, z: 0 })
  groupe.add(instances(new CylinderGeometry(0.4, 0.55, 3, 6), new MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1, flatShading: true }), arbres, (k) => 1.5 * k))
  groupe.add(instances(new ConeGeometry(2.6, 7, 7), new MeshStandardMaterial({ color: 0x2f6b35, roughness: 1, flatShading: true }), arbres, (k) => 6 * k))
  return groupe
}

/** Un ballon : douze pentagones sombres sur le blanc, aux sommets d'un icosaèdre. */
function ballon(): Mesh {
  const geo = new IcosahedronGeometry(1, 2)
  const sommets = new IcosahedronGeometry(1, 0).getAttribute('position')
  const coins: Vector3[] = []
  for (let i = 0; i < sommets.count; i++) {
    const v = new Vector3().fromBufferAttribute(sommets, i).normalize()
    if (!coins.some((c) => c.distanceTo(v) < 1e-3)) coins.push(v)
  }
  const position = geo.getAttribute('position')
  const couleurs: number[] = []
  const v = new Vector3()
  const clair = rvb(0xf4f4f4), sombre = rvb(0x22223a)
  for (let i = 0; i < position.count; i += 3) {
    let auCoin = false
    for (let k = 0; k < 3 && !auCoin; k++) {
      v.fromBufferAttribute(position, i + k).normalize()
      auCoin = coins.some((c) => c.distanceTo(v) < 1e-3)
    }
    const [r, g, b] = auCoin ? sombre : clair
    for (let k = 0; k < 3; k++) couleurs.push(r, g, b)
  }
  geo.setAttribute('color', new Float32BufferAttribute(couleurs, 3))
  return new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.45 }))
}

/* --- La scène -------------------------------------------------------------- */

export interface OptionsDuTir {
  /** Le système demande moins de mouvement : une seule vue, ni suivi, ni rebond. */
  reduit: boolean
}

export interface SceneDuTir {
  /** Un réglage a changé : le ballon revient au départ, la flèche montre l'angle. */
  viser(angle: number, vitesse: number): void
  /** Le ballon en vol, `t` secondes après le tir. */
  vol(t: number): void
  /** Le ballon est retombé à `portee` mètres, après une flèche de `fleche` mètres. */
  impact(portee: number, fleche: number): void
  detruire(): void
}

export function creerTir(toile: HTMLCanvasElement, options: OptionsDuTir): SceneDuTir {
  const moteur = creerMoteur(toile, {
    tic,
    onTaille: () => {
      ajusterLesEtiquettes()
      cadrerSansBouger()
    },
  })
  const camera = moteur.camera

  /*
   * Les étiquettes gardent la même taille à l'écran, de près comme de loin :
   * une hauteur en pixels (le texte en fait les deux cinquièmes), que le
   * cadre soit celui d'un téléphone ou d'un ordinateur.
   */
  const fixes = new Map<Sprite, number>()
  function etiquetteFixe(texte: string, pixels: number): Sprite {
    const e = etiquette(texte)
    ;(e.material as SpriteMaterial).sizeAttenuation = false
    fixes.set(e, pixels)
    regler(e, pixels)
    return e
  }
  function regler(e: Sprite, pixels: number) {
    const h = Math.max(1, toile.clientHeight)
    const y = (pixels / h) * 2 * Math.tan((camera.fov * Math.PI) / 360)
    e.scale.set(y * (256 / 96), y, 1)
  }
  function ajusterLesEtiquettes() {
    for (const [e, pixels] of fixes) regler(e, pixels)
  }
  function oublier(e: Sprite | null) {
    if (!e) return
    fixes.delete(e)
    e.parent?.remove(e)
    jeter(e)
  }

  const scene = new Scene()
  scene.add(ciel(0x2f7fd0, 0xb3daf3, 600))
  scene.fog = new Fog(0xb3daf3, 170, 520)
  scene.add(new HemisphereLight(0xcfe6ff, 0x4b5b2d, 1.1))
  const soleil = new DirectionalLight(0xfff0d2, 2.2)
  soleil.position.set(40, 60, 30)
  scene.add(soleil)
  scene.add(campagne(), pelouse(), tribune())

  // Les repères de distance, au bord de la ligne de tir : comme les graduations du dessin à plat.
  const plots = new InstancedMesh(new ConeGeometry(0.45, 1.1, 10), new MeshStandardMaterial({ color: 0xf08a24, roughness: 0.6 }), 6)
  const m = new Matrix4()
  ;[0, 20, 40, 60, 80, 100].forEach((d, i) => {
    m.makeTranslation(d, 0.55, 7)
    plots.setMatrixAt(i, m)
    if (!d) return
    // Sous le pied du plot, comme les graduations sous la ligne du sol : la
    // portée, elle, s'écrit au-dessus du fanion, et les deux ne se touchent pas.
    const e = etiquetteFixe(`${d} m`, 24)
    e.center.set(0.5, 1.2)
    e.position.set(d, 0, 7)
    scene.add(e)
  })
  scene.add(plots)

  const boule = ballon()
  boule.scale.setScalar(BALLON)
  const ombre = tache()
  scene.add(boule, ombre)

  // La visée : une flèche dans le plan du tir, un arc pour l'angle, et sa valeur.
  const jaune = new MeshBasicMaterial({ color: 0xffe066 })
  const visee = new Group()
  const fut = new Mesh(new CylinderGeometry(0.12, 0.12, 5, 8), jaune)
  fut.rotation.z = -Math.PI / 2
  fut.position.x = BALLON + 2.5
  const pointe = new Mesh(new ConeGeometry(0.42, 1.1, 12), jaune)
  pointe.rotation.z = -Math.PI / 2
  pointe.position.x = BALLON + 5.5
  const fleche = new Group()
  fleche.add(fut, pointe)
  const horizon = new Mesh(new BoxGeometry(5, 0.06, 0.06), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }))
  horizon.position.x = BALLON + 2.5
  visee.add(fleche, horizon)
  let arc: Mesh | null = null
  let valeurDeLAngle: Sprite | null = null
  scene.add(visee)

  // La trace : des points jaunes, comme le pointillé du dessin à plat.
  const trace = new InstancedMesh(new SphereGeometry(0.3, 8, 6), new MeshBasicMaterial({ color: 0xffe066 }), POINTS_DE_TRACE + 1)
  trace.count = 0
  scene.add(trace)

  // Le fanion du point de chute, et la poussière d'herbe.
  const fanion = new Group()
  const hampe = new Mesh(new CylinderGeometry(0.07, 0.07, 3.4, 6), new MeshStandardMaterial({ color: 0xffffff }))
  hampe.position.y = 1.7
  const toileDuFanion = new BufferGeometry()
  toileDuFanion.setAttribute('position', new Float32BufferAttribute([0, 3.4, 0, 0, 2.4, 0, 1.6, 2.9, 0], 3))
  toileDuFanion.computeVertexNormals()
  const drapeau = new Mesh(toileDuFanion, new MeshBasicMaterial({ color: 0x1f7a4d, side: DoubleSide }))
  fanion.add(hampe, drapeau)
  fanion.visible = false
  let mesure: Sprite | null = null
  scene.add(fanion)
  const herbe = new Points(new BufferGeometry(), new PointsMaterial({ color: 0x86ad4c, size: 0.4, transparent: true, depthWrite: false }))
  herbe.visible = false
  scene.add(herbe)
  let brins: { p: Vector3; v: Vector3 }[] = []
  let herbeFin = 0
  moteur.scene = scene

  /* L'état du tir. */
  let reglage: EtatProjectile = { angle: 30, vitesse: 20, arrivee: false }
  let mode: 'visee' | 'vol' | 'arrive' = 'visee'
  let rebondDebut = 0
  let portee = 0

  /* La caméra : un plan, un suivi, ou un mouvement de l'un à l'autre. */
  const vise = new Vector3()
  const butCamera = new Vector3(), butVise = new Vector3()
  let suivre = false
  let reculerA = 0
  let tween: { de: Vector3; vers: Vector3; viseDe: Vector3; viseVers: Vector3; debut: number; duree: number } | null = null
  let plan: 'tireur' | 'large' = options.reduit ? 'large' : 'tireur'
  let large = { x: 100, y: 30 }

  const etroit = () => camera.aspect < 1.3
  function planDuTireur() {
    return etroit()
      ? { camera: new Vector3(-6, 3.4, 14), vise: new Vector3(8, 3, 0) }
      : { camera: new Vector3(-7, 3.6, 15), vise: new Vector3(10, 3.4, 0) }
  }
  /** Le plan large : de quoi voir le départ, la chute et le haut de l'arc. */
  function planLarge(xMax: number, yMax: number) {
    const x0 = -6, x1 = Math.max(40, xMax) + 8
    const h = Math.max(10, yMax) + 6
    const demi = Math.tan((camera.fov * Math.PI) / 360)
    const recul = Math.max((x1 - x0) / 2 / (demi * camera.aspect), h / 2 / demi) * 1.08
    const cx = (x0 + x1) / 2
    return { camera: new Vector3(cx - recul * 0.06, h * 0.5 + recul * 0.08, recul), vise: new Vector3(cx, h * 0.48, 0) }
  }
  function placer(cadre: { camera: Vector3; vise: Vector3 }, duree = 0) {
    suivre = false
    if (!duree || options.reduit) {
      tween = null
      camera.position.copy(cadre.camera)
      vise.copy(cadre.vise)
      camera.lookAt(vise)
      return
    }
    tween = { de: camera.position.clone(), vers: cadre.camera, viseDe: vise.clone(), viseVers: cadre.vise, debut: performance.now(), duree }
  }
  function cadrerSansBouger() {
    if (suivre || tween) return
    placer(plan === 'tireur' ? planDuTireur() : planLarge(large.x, large.y))
  }

  function poserLeBallon(x: number, y: number) {
    boule.position.set(x, y + BALLON, 0)
    const haut = Math.min(1, y / 30)
    ombre.position.set(x, 0.06, 0)
    ombre.scale.setScalar(BALLON * (2.4 + haut * 3))
    ;(ombre.material as MeshBasicMaterial).opacity = 0.75 - haut * 0.55
  }

  function tracer(t: number) {
    const total = dureeDuVol(reglage)
    let n = 0
    for (let k = 0; k <= POINTS_DE_TRACE; k++) {
      const tk = (total * k) / POINTS_DE_TRACE
      if (tk > t + 1e-6) break
      const p = position(reglage, tk)
      m.makeTranslation(p.x, p.y + BALLON, 0)
      trace.setMatrixAt(n++, m)
    }
    trace.count = n
    trace.instanceMatrix.needsUpdate = true
  }

  function tic(dt: number, maintenant: number): boolean {
    let anime = false
    if (tween) {
      const t = Math.min(1, (maintenant - tween.debut) / tween.duree)
      const k = easeInOut(t)
      camera.position.lerpVectors(tween.de, tween.vers, k)
      vise.lerpVectors(tween.viseDe, tween.viseVers, k)
      camera.lookAt(vise)
      anime = true
      if (t >= 1) tween = null
    } else if (suivre) {
      // Le suivi : la caméra rattrape le ballon en douceur, sans à-coups.
      const k = 1 - Math.exp(-dt * 3.2)
      camera.position.lerp(butCamera, k)
      vise.lerp(butVise, k)
      camera.lookAt(vise)
      anime = camera.position.distanceTo(butCamera) > 0.05 || mode === 'vol'
      if (reculerA && maintenant >= reculerA) {
        reculerA = 0
        plan = 'large'
        placer(planLarge(large.x, large.y), 1400)
        anime = true
      }
    }
    if (reculerA) anime = true
    if (rebondDebut) {
      // Deux petits rebonds sur place : le ballon reste au point de chute.
      const t = (maintenant - rebondDebut) / 1000
      if (t > 0.9) {
        rebondDebut = 0
        poserLeBallon(portee, 0)
      } else {
        poserLeBallon(portee, Math.abs(Math.sin(t * Math.PI * 3.3)) * 1.6 * Math.exp(-t * 3.5))
      }
      anime = true
    }
    if (brins.length && maintenant < herbeFin) {
      const positions: number[] = []
      for (const b of brins) {
        b.v.y -= G * 0.6 * dt
        b.p.addScaledVector(b.v, dt)
        if (b.p.y < 0.05) b.p.y = 0.05
        positions.push(b.p.x, b.p.y, b.p.z)
      }
      herbe.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
      ;(herbe.material as PointsMaterial).opacity = Math.max(0, (herbeFin - maintenant) / 700)
      anime = true
    } else if (brins.length) {
      brins = []
      herbe.visible = false
      moteur.salir()
    }
    return anime
  }

  function remettreLaVisee(angle: number) {
    const rad = (angle * Math.PI) / 180
    fleche.rotation.z = rad
    if (arc) {
      visee.remove(arc)
      jeter(arc)
    }
    arc = new Mesh(new TorusGeometry(3, 0.07, 6, 32, rad), new MeshBasicMaterial({ color: 0xffffff }))
    visee.add(arc)
    oublier(valeurDeLAngle)
    valeurDeLAngle = etiquetteFixe(`${String(angle).replace('.', ',')}°`, 26)
    valeurDeLAngle.position.set(Math.cos(rad / 2) * 4.6, Math.sin(rad / 2) * 4.6 + 0.4, 0)
    visee.add(valeurDeLAngle)
    visee.position.set(0, BALLON, 0)
    visee.visible = true
  }

  function effacerLeTir() {
    trace.count = 0
    fanion.visible = false
    rebondDebut = 0
    brins = []
    herbe.visible = false
    reculerA = 0
  }

  remettreLaVisee(reglage.angle)
  poserLeBallon(0, 0)
  placer(options.reduit ? planLarge(100, 30) : planDuTireur())
  moteur.reveiller()

  return {
    viser(angle, vitesse) {
      reglage = { angle, vitesse, arrivee: false }
      mode = 'visee'
      effacerLeTir()
      remettreLaVisee(angle)
      boule.rotation.set(0, 0, 0)
      poserLeBallon(0, 0)
      if (!options.reduit && (plan !== 'tireur' || suivre)) {
        plan = 'tireur'
        placer(planDuTireur(), 800)
      }
      moteur.reveiller()
    },

    vol(t) {
      if (mode !== 'vol') {
        mode = 'vol'
        effacerLeTir()
        visee.visible = false
      }
      const p = position(reglage, t)
      poserLeBallon(p.x, p.y)
      // Le ballon tourne sur lui-même en avançant.
      boule.rotation.z = -p.x / (BALLON * 2.2)
      tracer(t)
      if (!options.reduit) {
        tween = null
        suivre = true
        const loin = etroit() ? 44 : 34
        butVise.set(p.x + 4, Math.max(3, p.y * 0.75), 0)
        butCamera.set(p.x - 9, 5 + p.y * 0.45, loin)
      }
      moteur.reveiller()
    },

    impact(r, h) {
      mode = 'arrive'
      portee = r
      large = { x: r, y: h }
      poserLeBallon(r, 0)
      tracer(Infinity)
      visee.visible = false
      fanion.position.set(r, 0, 2.2)
      oublier(mesure)
      mesure = etiquetteFixe(`${String(Math.round(r * 10) / 10).replace('.', ',')} m`, 32)
      mesure.center.set(0.5, -0.25)
      mesure.position.set(0, 3.4, 0)
      fanion.add(mesure)
      fanion.visible = true
      if (options.reduit) {
        plan = 'large'
        placer(planLarge(r, h))
      } else {
        rebondDebut = performance.now()
        brins = Array.from({ length: 36 }, (_, k) => {
          const angle = (k / 36) * Math.PI * 2
          const v = 1.4 + (k % 4) * 0.6
          return { p: new Vector3(r + Math.cos(angle) * BALLON, 0.1, Math.sin(angle) * BALLON), v: new Vector3(Math.cos(angle) * v, 2.4 + (k % 3), Math.sin(angle) * v) }
        })
        herbe.visible = true
        herbeFin = performance.now() + 900
        // On regarde le point de chute un instant, puis on recule pour voir tout l'arc.
        suivre = true
        butVise.set(r, 2, 0)
        butCamera.set(r - 8, 6, etroit() ? 40 : 30)
        reculerA = performance.now() + 900
      }
      moteur.reveiller()
    },

    detruire() {
      moteur.detruire()
      jeter(scene)
    },
  }
}

/** Le navigateur sait-il dessiner en 3D ? (la page le demande à cette scène) */
export { sait3D } from '../monde3d/pieces'
