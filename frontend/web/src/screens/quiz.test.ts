import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Les quiz, côté site : ce qui se casserait sans bruit.
 *
 * --- Pourquoi un navigateur est le pire endroit pour une correction ----
 *
 * Un APK se décompile en quelques minutes. Un onglet, lui, montre chaque
 * réponse de l'API **sans rien installer** : clic droit, inspecter, réseau.
 *
 * Si `quiz_answers.correcte` descendait ici, le quiz ne mesurerait rien du
 * tout — et ce ne serait pas une fuite détectable : l'écran marcherait
 * parfaitement, les notes seraient simplement toutes bonnes.
 *
 * Quatre des épreuves de ce fichier ne gardent que cela.
 */
const ecran = (() => {
  /*
   * Sans ses commentaires.
   *
   * L'en-tête du fichier parle longuement de `correcte`, de la correction et
   * du hors ligne — pour expliquer ce qu'on ne fait PAS. Un garde qui lirait
   * le source brut trouverait chaque mot qu'il interdit dans sa propre
   * justification.
   *
   * Treizième fois dans ce dépôt.
   */
  return readFileSync('src/screens/Quiz.tsx', 'utf-8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/^\s*\/\/.*$/gm, '')
})()

const serveur = readFileSync('src/api/server.ts', 'utf-8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

describe('la correction ne descend jamais dans le navigateur', () => {
  it('LE TYPE D’UNE RÉPONSE REÇUE NE PORTE PAS DE MARQUE', () => {
    /*
     * `EtapeAPasser.answers` porte un identifiant, un rang et un libellé.
     *
     * Ajouter `correcte: boolean` serait une ligne, elle passerait toute
     * revue parce qu'elle ressemble à de la complétude — et elle annulerait
     * tous les quiz du produit.
     *
     * `ReponseSaisie` en porte un, et c'est normal : c'est ce que le
     * professeur **écrit**. On ne lit donc que le type de lecture.
     */
    const debut = serveur.indexOf('export interface EtapeAPasser')
    expect(debut, 'EtapeAPasser a disparu').toBeGreaterThan(0)
    const corps = serveur.slice(debut, serveur.indexOf('}', debut))

    expect(
      corps.includes('correcte'),
      'une étape reçue porte la correction : le quiz ne mesure plus rien, et '
        + 'l’onglet réseau la montre sans rien installer',
    ).toBe(false)

    // Et elle porte bien ce qu'il faut pour afficher l'étape.
    expect(corps).toContain('libelle')
    expect(corps).toContain('question')
    expect(corps).toContain('secondes')
  })

  it('c’est le serveur qui corrige, et il reçoit ce qui est coché', () => {
    // L'appel porte l'étape et ce qui est coché. On ne fige plus la ligne
    // entière : elle a gagné un objet d'options le 08/11, et une épreuve qui
    // casse sur une reformulation fait douter du code plutôt que du test.
    /*
     * `aEnvoyer` depuis le 14/12 : ce qui part dépend du type. Un ensemble
     * pour `QA` et `TF`, une suite pour `ORDER`, les vis-à-vis de chaque rang
     * pour `MATCH`. Le nom reste épinglé pour la même raison que `cochees`
     * l'était : le remplacer par une liste vide garderait l'appel, l'épreuve
     * resterait verte, et toutes les réponses deviendraient fausses.
     */
    expect(ecran).toContain('quizApi.corriger(etape.id, aEnvoyer')
    // Et les trois formes sont bien distinguées, pas réduites à une.
    expect(ecran, 'un `ORDER` n’envoie plus sa suite').toMatch(
      /forme === 'ORDER'\s*\?\s*ordre/,
    )
    expect(ecran, 'un `MATCH` n’envoie plus ses vis-à-vis').toContain(
      "couples[reponse.id] ?? ''",
    )

    /*
     * Et le chrono tombé sans rien de coché est signalé comme tel.
     *
     * Depuis 0066 la correction inscrit le résultat. Sans ce drapeau, une
     * étape expirée s'inscrirait **fausse** — et dix fausses à l'étape 9
     * disent que la classe a une lacune, là où dix expirées disent que son
     * chrono est trop court. Le professeur corrigerait le mauvais défaut.
     */
    expect(ecran).toContain('expire: parLeTemps && !aRepondu')
  })

  it('les bonnes réponses ne s’affichent qu’après la tentative', () => {
    /*
     * `corrige` est faux jusqu'à la validation, et la mise en vert en dépend.
     * Sans cette condition, la bonne réponse serait verte **avant** qu'on
     * réponde — et l'écran aurait l'air parfaitement normal pour qui écrit le
     * code.
     */
    expect(ecran).toContain('corrige && correction.correctes.includes')
  })

  it('aucun écran ne touche aux tables d’étapes', () => {
    /*
     * Le détour tentant : lire `quiz_steps` en direct par Supabase pour
     * éviter un aller-retour. Les deux tables n'ont **aucune** politique de
     * lecture, donc la requête échouerait — mais une politique ajoutée un
     * jour « pour débloquer l'écran » ouvrirait tout.
     */
    /*
     * `.from('` et non `from(` : `Array.from({ length: total })` contient
     * `from(`, et le garde accusait donc le compteur d'étapes. Un motif trop
     * large accuse du code correct, et une épreuve qui crie sur du code
     * correct finit désactivée.
     */
    for (const interdit of ['quiz_answers', 'quiz_steps', ".from('"]) {
      expect(
        ecran.includes(interdit),
        `l’écran touche à « ${interdit} » : la correction n’existe que sur le `
          + 'serveur',
      ).toBe(false)
    }
  })
})

describe('le temps écoulé n’est pas une erreur', () => {
  it('TROIS COMPTES, ET NON DEUX', () => {
    /*
     * « 3 sur 10 » et « 3 sur 10, dont 5 fois le temps a manqué » ne disent
     * pas la même chose : le premier dit qu'on ne sait pas, le second qu'on
     * est trop lent, et le remède n'est pas le même.
     *
     * Les fondre est une ligne de moins et un conseil faux.
     */
    /*
     * --- Les trois états, et non les trois compteurs (15/11) ---------
     *
     * L'écran tenait `{ justes, fausses, manquees }`. Il tient désormais
     * la liste des étapes passées, chacune avec son statut, parce que
     * l'écran final doit nommer les questions ratées et non seulement
     * les compter — les trois nombres s’en déduisent.
     *
     * L'invariant que ce test défend n'a pas bougé d'un pouce : un temps
     * écoulé reste un troisième cas. Seul l’endroit où il s’écrit a
     * changé.
     */
    for (const statut of ['juste', 'fausse', 'manquee']) {
      expect(ecran, `le statut « ${statut} » a disparu`).toContain(
        `'${statut}'`,
      )
    }
    /*
     * Et la BRANCHE, pas seulement le mot.
     *
     * Chercher « manquee » ne suffirait pas : le mot paraît aussi dans le
     * type, dans le filtre du score et dans l'étiquette affichée.
     * Remplacer l'affectation par `'fausse'` garderait les occurrences,
     * l’épreuve resterait verte, et le temps écoulé redeviendrait une
     * erreur.
     */
    /*
     * `!aRepondu` depuis le 14/12, et non `cochees.length === 0` : « avoir
     * répondu » ne veut pas la même chose selon le type — une case cochée,
     * un arrangement, ou TOUS les mots appariés. Un seul endroit le dit, pour
     * que le bouton « Valider » et ce comptage restent d'accord.
     */
    expect(ecran).toContain('parLeTemps && !aRepondu')
    expect(
      ecran,
      'sans cette définition unique, un appariement à moitié fait compte '
        + 'comme répondu',
    ).toContain('const aRepondu =')
    /*
     * L'ancre est `setParcours`, et non `statut:`.
     *
     * `statut:` paraît d'abord dans le type `Passage`, au-dessus du
     * composant ; en partant de là, la recherche tombait sur l'autre
     * `parLeTemps && !aRepondu` — celui de l'option `expire` envoyée au
     * serveur — et lisait la mauvaise branche.
     */
    const affectation = ecran.slice(
      ecran.indexOf(
        'parLeTemps && !aRepondu',
        ecran.indexOf('setParcours((liste)'),
      ),
    )
    expect(
      affectation.slice(0, 120),
      'un temps écoulé doit mener à « manquee » et à rien d’autre',
    ).toContain("'manquee'")
  })

  it('et une correction qui n’aboutit pas ne compte rien', () => {
    /*
     * Compter faux une étape dont la correction n'est pas revenue donnerait
     * une note qui dépend du réseau.
     */
    const attrape = ecran.slice(
      ecran.indexOf('} catch (cause) {', ecran.indexOf('const valider =')),
    )
    expect(
      attrape.slice(0, attrape.indexOf('} finally')).includes('fausses:'),
      'une panne de réseau est comptée comme une mauvaise réponse',
    ).toBe(false)
  })

  it('rien n’est enregistré : la correction est une lecture', () => {
    /*
     * `corriger_etape` est `stable` côté serveur, et c'est volontaire :
     * conserver les tentatives demande d'avoir tranché ce que vaut une étape
     * dont le temps est écoulé. Écrire des notes avant cela mettrait la
     * décision dans des **données**, et une donnée fausse est la chose la
     * plus chère à corriger.
     *
     * Donc aucun appel d'enregistrement de note depuis cet écran.
     */
    for (const interdit of ['tentative', 'attempt', 'enregistrerNote']) {
      expect(ecran.includes(interdit)).toBe(false)
    }
  })
})

describe('ce que les croquis demandent', () => {
  it('dix secondes par défaut', () => {
    /*
     * Six à l’origine, dix depuis le 15/11.
     *
     * Le défaut vit à trois endroits — ce champ, le schéma de validation
     * du serveur et la colonne `quiz_steps.secondes` (migration 0067) —
     * parce que les trois décident, selon le chemin par lequel l’étape
     * entre. Ce test ne tient que le premier ; `check:sql` et le schéma
     * tiennent les autres.
     */
    expect(ecran).toContain("useState('10')")
    // Et l'étape neuve repart à dix : elle n'hérite pas du temps de la
    // précédente.
    expect(ecran).toContain("setSecondes('10')")
  })

  it('sans image, un « ? » — et le même des deux côtés', () => {
    /*
     * Le troisième croquis : « If no Img showing splash ».
     *
     * Les deux écrans doivent le montrer : la saisie pour que le professeur
     * voie ce qu'il publie, le passage parce que c'est là que ça compte. Si
     * seul l'un des deux l'avait, le professeur croirait avoir déposé une
     * image.
     */
    const splashs = [...ecran.matchAll(/quizimg__splash/g)]
    expect(
      splashs.length,
      'le « ? » n’est plus des deux côtés : un professeur croirait avoir '
        + 'déposé une image',
    ).toBe(2)
  })

  it('l’image devient une adresse signée, pas une clé', () => {
    /*
     * Le serveur signe chaque étape à la lecture. Sans cela le champ
     * arriverait rempli et l'image ne s'afficherait jamais — et l'écran
     * montrerait le « ? » prévu pour l'absence d'image. **Un dépôt réussi se
     * lirait exactement comme un dépôt qu'on n'a pas fait.**
     */
    expect(serveur).toContain('imageUrl: string | null')
    expect(ecran).toContain('etape.imageUrl')
  })

  it('l’étape part au serveur avant d’ouvrir la suivante', () => {
    const continuer = ecran.slice(ecran.indexOf('async function continuer()'))
    expect(
      continuer.indexOf('await enregistrer()'),
      'le rang avance avant que l’étape soit partie',
    ).toBeLessThan(continuer.indexOf('setPosition'))
  })

  it('une étape incomplète est refusée avant « Continuer »', () => {
    /*
     * Une étape sans réponse marquée vraie ne peut être réussie par
     * personne, et cela ne se voit **qu'en passant le quiz**.
     *
     * Le serveur refuse à la publication, et c'est la barrière. Refuser ici
     * est le moment où la personne peut encore corriger l'étape qu'elle a
     * sous les yeux.
     */
    expect(ecran).toContain('!remplies.some((r) => r.correcte)')
    expect(ecran).toContain('remplies.length < 2')
  })
})

describe('le brouillon a un chemin de retour', () => {
  it('MES QUIZ EST ATTEIGNABLE DEPUIS LE TABLEAU DE BORD', () => {
    /*
     * C'est ce qui justifie d'écrire le brouillon en base. Sans cet écran, on
     * aurait pris la peine de ne rien perdre et perdu le moyen d'y revenir —
     * et la précaution passerait pour une fuite.
     */
    const bord = readFileSync('src/screens/Dashboard.tsx', 'utf-8')
    // Créer un quiz a quitté le tableau le 15/12 : le bouton (+) du même écran
    // le proposait déjà, et « Mes quiz » porte « Nouveau quiz ».
    expect(bord).toContain('<AjoutRapide role={session?.role} />')
    const ajout = readFileSync('src/components/AjoutRapide.tsx', 'utf-8')
    expect(ajout).toContain("to: '/quiz/nouveau'")
    const quiz = readFileSync('src/screens/Quiz.tsx', 'utf-8')
    expect(quiz).toContain("navigate('/quiz/types')")
    expect(
      bord,
      'plus aucun chemin vers les brouillons : les enregistrer ne sert plus '
        + 'à rien',
    ).toContain("navigate('/quiz/mes-quiz')")
  })

  it('et une reprise continue à l’étape suivante', () => {
    /*
     * Le lien a change d'ecran le 15/11, pas de sens.
     *
     * Il vivait dans le `onClick` de la liste, qui ouvrait l'editeur
     * directement ; il vit maintenant sur « Modifier les étapes » dans
     * `GererQuiz`, ou il est nomme. La variable s'appelle donc `quiz` et
     * non `q` — d'ou une expression plutot qu'une chaine litterale : ce
     * qui compte est le `+ 1`, et non le nom qui le porte.
     */
    expect(
      ecran,
      'une reprise repart de la premiere etape : les etapes deja saisies '
        + 'seraient reecrites',
    ).toMatch(/saisie\?depart=\$\{[\w.]+\.etapes \+ 1\}/)
  })
})

/**
 * Le chrono tombe, et l'étape suivante vient — avec le temps de lire.
 *
 * --- Les deux défauts que ces tests empêchent de revenir ----------------
 *
 * Demande du 15/11 : « the steps when time is finished must move to the next
 * one ». Le chrono corrigeait l'étape et s'arrêtait là : l'écran restait sur
 * une question figée, à attendre un clic sur « Suivant » que rien
 * n'annonçait. Un quiz minuté se terminait sur une étape morte.
 *
 * Le défaut symétrique, en corrigeant celui-là : passer **à l'instant** où
 * le chrono tombe. La bonne réponse vient de s'afficher en vert, et c'est ce
 * que l'élève vient apprendre — la faire disparaître dans la même frame
 * donne un quiz qui enchaîne sans rien enseigner.
 *
 * Aucun des deux ne lève d'erreur. Le premier laisse un écran immobile, le
 * second un écran trop rapide, et les deux s'affichent parfaitement.
 */
describe('le passage à l’étape suivante', () => {
  it('se fait tout seul quand le temps est écoulé', () => {
    const effet = ecran.slice(ecran.indexOf('if (!tempsEcoule || !correction) return'))
    expect(
      effet.slice(0, 400),
      'le temps écoulé ne mène plus à l’étape suivante',
    ).toMatch(/setIndex|setFini/)
  })

  it('laisse le temps de lire la bonne réponse', () => {
    /*
     * Le délai, nommément. Un `setTimeout` à 0 — ou l'appel direct, sans
     * minuterie — passerait ce test s'il ne cherchait que `setIndex`.
     */
    const effet = ecran.slice(ecran.indexOf('if (!tempsEcoule || !correction) return'))
    const delai = effet.match(/\}, (\d+)\)/)
    expect(delai, 'le passage automatique n’a plus de délai').not.toBeNull()
    expect(
      Number(delai?.[1]),
      'un délai sous deux secondes ne laisse pas lire la bonne réponse',
    ).toBeGreaterThanOrEqual(2000)
  })

  it('et une réponse donnée à la main garde son bouton', () => {
    /*
     * Le délai ne vaut que pour le temps écoulé. Si l'écran avançait seul
     * après chaque correction, un élève qui répond vite n'aurait jamais le
     * temps de lire pourquoi il s'est trompé.
     */
    expect(ecran).toContain('Suivant')
  })
})

/**
 * L'image d'une étape laisse la place à la question.
 *
 * --- Le défaut que ce test empêche de revenir ---------------------------
 *
 * Le cadre faisait `width: 100%` sur un rapport 16/10 : dans la colonne de
 * lecture de 720 px, cela donne 450 px de hauteur d'image. Le chrono, la
 * question et quatre réponses passaient dessous — sur un téléphone, les
 * réponses sortaient de l'écran, et il fallait faire défiler pendant que le
 * temps tourne. Dix secondes ne suffisent pas pour chercher où cliquer.
 *
 * Le défaut est invisible à la lecture du code : la règle est correcte, et
 * c'est sa conséquence à l'écran qui ne l'est pas.
 */
describe('la taille de l’image d’une étape', () => {
  const css = readFileSync('src/styles/app.css', 'utf-8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  )

  it('est bornée en hauteur, et non étalée sur la largeur', () => {
    const regle = css.slice(
      css.indexOf('.quizimg__cadre--grand'),
      css.indexOf('}', css.indexOf('.quizimg__cadre--grand')),
    )
    expect(regle, 'la règle a disparu').toContain('aspect-ratio')
    expect(
      regle,
      'la hauteur n’est plus bornée : l’image repousse les réponses hors de '
        + 'l’écran pendant que le chrono tourne',
    ).toMatch(/height:\s*clamp\(/)
    expect(
      // `(?<!-)` : `max-width: 100%` contient « width: 100% », et c'est
      // une borne, pas le defaut qu'on surveille.
      /(?<!-)width:\s*100%/.test(regle),
      'la largeur mène de nouveau : c’est ce qui donnait 450 px de hauteur',
    ).toBe(false)
  })
})

/**
 * Ouvrir un quiz n'est pas le modifier.
 *
 * --- Le défaut que ces tests empêchent de revenir ----------------------
 *
 * Demande du 15/11 : « he should not go directly to the steps (editing it)
 * when clicking on one ».
 *
 * La liste choisissait le geste à la place de son auteur, en lisant
 * `status` : un brouillon ouvrait l'éditeur d'étapes à la position suivante,
 * un quiz en ligne ouvrait ses résultats. Le premier est le plus engageant
 * de tous les gestes possibles — regarder son quiz y ajoutait une étape — et
 * rien à l'écran n'annonçait qu'on allait écrire.
 *
 * Le défaut ne lève rien : l'écran demandé s'affiche, simplement ce n'est
 * pas celui qu'on voulait.
 */
describe('un clic dans « Mes quiz »', () => {
  /** Le corps de `MesQuiz`, jusqu'à l'écran suivant. */
  const mesQuiz = ecran.slice(
    ecran.indexOf('export function MesQuiz'),
    ecran.indexOf('export function GererQuiz'),
  )

  it('ouvre l’écran du quiz, et non l’éditeur d’étapes', () => {
    expect(mesQuiz, '`MesQuiz` est introuvable').not.toBe('')
    expect(mesQuiz).toContain('/gerer`')
    expect(
      mesQuiz.includes('saisie?depart='),
      'la liste repart droit dans l’éditeur : ouvrir un quiz pour le '
        + 'regarder ajoute une étape',
    ).toBe(false)
  })

  it('et ne choisit plus le geste d’après le statut', () => {
    const clic = mesQuiz.slice(mesQuiz.indexOf('onClick={'))
    expect(
      clic.slice(0, 200).includes("status === 'DRAFT'"),
      'le clic lit de nouveau `status` pour décider où aller',
    ).toBe(false)
  })

  it('les trois statuts se disent, parce qu’il y en a trois', () => {
    /*
     * L'étiquette ne regardait que `DRAFT` : tout le reste s'annonçait « En
     * ligne ». C'était exact tant que `HIDDEN` n'était écrit par personne.
     * `retirer_quiz` (0068) le rend atteignable, et un quiz retiré se
     * serait présenté comme publié dans sa propre liste.
     */
    for (const mot of ['Brouillon', 'En ligne', 'Retiré']) {
      expect(mesQuiz, `« ${mot} » a disparu de la liste`).toContain(mot)
    }
  })
})

/**
 * L'écran d'un quiz porte les quatre gestes, et la suppression se confirme.
 */
describe('l’écran d’un quiz', () => {
  const gerer = ecran.slice(ecran.indexOf('export function GererQuiz'))

  it('mène aux étapes, à l’essai et aux résultats', () => {
    expect(gerer).toContain('/saisie?depart=')
    expect(gerer).toContain('/essai`')
    expect(gerer).toContain('/resultats`')
  })

  it('pousse en ligne ou retire, selon l’état', () => {
    expect(gerer).toContain('quizApi.publier')
    expect(gerer).toContain('quizApi.retirer')
  })

  it('demande une confirmation avant de supprimer', () => {
    /*
     * Deux gestes, et le titre du quiz dans le libellé du second. Un
     * `supprimer` câblé directement sur le premier clic détruirait un quiz
     * sur une main qui glisse — et le serveur ne protège que les quiz déjà
     * passés, pas les brouillons.
     */
    expect(gerer).toContain('confirme')
    const avantConfirmation = gerer.slice(0, gerer.indexOf('confirme ? ('))
    expect(
      avantConfirmation.includes("agir('supprimer')"),
      'la suppression part au premier clic',
    ).toBe(false)
  })
})
