/**
 * Un numéro guinéen, ramené à sa forme unique.
 *
 * --- Le défaut que ce module corrige ------------------------------------
 *
 * L'adresse du compte est dérivée du numéro : il n'y a pas de boîte derrière,
 * c'est un identifiant stable faute de fournisseur SMS. La dérivation ne
 * gardait que les chiffres. Le même numéro, tapé de trois façons, donnait
 * donc trois comptes différents :
 *
 *     620000101        ->  620000101@telephone.eduquali.gn
 *     +224620000101    ->  224620000101@telephone.eduquali.gn
 *     0620000101       ->  0620000101@telephone.eduquali.gn
 *
 * Le champ affiche bien « +224 » à gauche, non modifiable, et l'indice dit
 * « 9 chiffres ». Mais on colle un numéro depuis ses contacts, où il est
 * enregistré en entier — et rien ne l'empêche : le champ accepte douze
 * caractères.
 *
 * Les conséquences se voient à deux moments, et jamais au bon :
 *
 *   * à l'inscription, on crée un second compte sans le savoir — l'écran dit
 *     « compte créé », tout se passe bien, et les paiements, les cours et les
 *     enfants du premier compte sont ailleurs ;
 *   * à la connexion, Supabase répond **400** sur
 *     `/auth/v1/token?grant_type=password` — « identifiants invalides » pour
 *     un numéro dont la personne est sûre, et elle l'est : c'est bien le sien.
 *
 * --- La forme retenue ----------------------------------------------------
 *
 * **Neuf chiffres, sans indicatif ni zéro de tête.** C'est la forme qu'un
 * Guinéen dicte, celle qu'affichent les écrans, et celle que le champ
 * demande. L'indicatif est porté par le préfixe non modifiable, où il
 * n'ajoute aucune ambiguïté.
 *
 * --- Pourquoi un module à part, et pure --------------------------------
 *
 * Cette fonction décide de **l'identité d'un compte**. Elle doit être
 * vérifiable sans réseau, sans base et sans navigateur, et elle doit dire la
 * même chose que son jumeau Dart — `SupabaseAuthApi.emailFor`, côté mobile.
 * Deux formules qui divergent feraient deux comptes pour la même personne, et
 * ce serait invisible jusqu'au jour où elle change d'appareil.
 */

/**
 * Les neuf chiffres d'un numéro guinéen, quelle que soit la façon de le taper.
 *
 * Rend la saisie nettoyée telle quelle si elle ne ressemble pas à un numéro
 * guinéen : ce module identifie, il ne valide pas. Refuser ici
 * transformerait une faute de frappe en page blanche, alors que la
 * validation du champ a déjà un message à offrir.
 */
export function numeroNational(saisi: string): string {
  let chiffres = saisi.replace(/\D/g, '')

  /*
   * On pèle de l'extérieur vers l'intérieur, et dans cet ordre : le code de
   * sortie international, puis l'indicatif du pays, puis le zéro de tête.
   *
   * L'ordre a été trouvé par une épreuve qui a échoué : `00224620000101` —
   * la forme qu'enregistrent les téléphones d'avant le « + », et qu'on
   * retrouve dans les carnets d'adresses anciens. En commençant par
   * l'indicatif, `224` n'était pas en tête, rien n'était retiré, et le `0`
   * seul laissait `0224620000101` : un troisième compte pour la même
   * personne. Peler par l'extérieur règle les trois cas d'un coup.
   *
   * Chaque retrait exige qu'il reste **plus** de neuf chiffres. Un abonné
   * dont les neuf chiffres commencent par 224 ou par 0 garde donc les siens :
   * lui couper son numéro lui ferait perdre son compte, ce qui est pire que
   * l'ambiguïté qu'on cherche à lever.
   */
  if (chiffres.startsWith('00') && chiffres.length > 9) {
    chiffres = chiffres.slice(2)
  }
  if (chiffres.startsWith('224') && chiffres.length > 9) {
    chiffres = chiffres.slice(3)
  }
  if (chiffres.startsWith('0') && chiffres.length > 9) {
    chiffres = chiffres.slice(1)
  }

  return chiffres
}

/**
 * L'adresse qui identifie le compte.
 *
 * **Doit rester identique à `SupabaseAuthApi.emailFor` du client mobile.**
 */
export function adresseDuCompte(saisi: string): string {
  return `${numeroNational(saisi)}@telephone.eduquali.gn`
}

/**
 * Le numéro tel qu'on le tape : `620 00 01 01`.
 *
 * --- Pourquoi la mise en forme vit ICI et non dans le champ ---------------
 *
 * Deux écrans demandent un numéro — la connexion et l'inscription — et un
 * troisième le demandera. Écrite dans chaque champ, la formule diverge au
 * premier qui ajoute un tiret ; et deux formes différentes pour une même
 * saisie se remarquent entre deux pages.
 *
 * Elle est à côté de `numeroNational` à dessein : l'une habille, l'autre
 * identifie, et c'est **cette dernière** qui décide du compte. Ce que cette
 * fonction ajoute ne doit donc jamais changer le compte trouvé — d'où
 * l'épreuve qui le vérifie dans `numero.test.ts`.
 *
 * --- Le découpage, et pourquoi 3 puis 2-2-2 -----------------------------
 *
 * C'est la forme guinéenne : `620 00 01 01`. Les trois premiers chiffres sont
 * l'opérateur et le préfixe, les six suivants se lisent par paires. C'est
 * aussi la forme que `shared/identite/numeros.json` donne en exemple, donc
 * celle qu'une personne reconnaît quand elle relit son numéro.
 *
 * --- Ce qu'elle ne fait pas ---------------------------------------------
 *
 * Elle ne refuse rien et ne tronque rien au-delà de neuf chiffres : un abonné
 * dont le numéro en compte dix doit pouvoir le taper et lire un message de
 * champ, pas voir ses frappes disparaître sans explication.
 */
export function numeroEnForme(saisi: string): string {
  /*
   * --- Pourquoi `numeroNational` et non les chiffres bruts ------------
   *
   * La premiere version groupait les chiffres tels quels, et **elle cassait
   * l'identification**. Colle `+224620000101`, elle affichait
   * « 224 62 00 00 » — les neuf premiers chiffres, indicatif compris. Or
   * neuf chiffres commencant par 224 sont **intouchables** par
   * `numeroNational` : ils passent pour un vrai numero. La personne aurait
   * donc eu un second compte selon qu'elle tape ou qu'elle colle.
   *
   * Trouve par l'epreuve « l'habillage ne change jamais le compte trouve »,
   * sur la forme internationale du fichier partage. C'etait exactement le
   * defaut que ce fichier existe pour empecher, et il est reapparu par le
   * chemin le plus innocent : une mise en forme.
   *
   * On habille donc le **numero identifie**, jamais la frappe brute. Effet
   * de bord utile : coller un numero international affiche sa forme
   * nationale, ce qui est ce qu'on veut voir.
   */
  const chiffres = numeroNational(saisi).slice(0, 9)
  const morceaux = [
    chiffres.slice(0, 3),
    chiffres.slice(3, 5),
    chiffres.slice(5, 7),
    chiffres.slice(7, 9),
  ].filter((m) => m !== '')
  return morceaux.join(' ')
}
