/**
 * Un numero guineen, ramene a sa forme unique — la version du serveur.
 *
 * --- Pourquoi une troisieme copie ---------------------------------------
 *
 * Il en existait deja deux : `frontend/web/src/api/numero.ts` et
 * `SupabaseAuthApi.emailFor` cote mobile. Le serveur n'en avait pas, parce
 * qu'il n'avait jamais eu a identifier quelqu'un par son numero : les comptes
 * se creaient depuis les clients.
 *
 * Depuis le 22/10, une ecole inscrit ses professeurs, et c'est le serveur qui
 * cree le compte. Il doit donc deriver l'identite exactement comme les deux
 * autres — un numero normalise differemment ici donnerait un SECOND compte a
 * un professeur qui en a deja un, et ni lui ni son ecole ne le verraient :
 * l'ecran dirait « professeur cree ».
 *
 * Les trois copies sont eprouvees contre `shared/identite/numeros.json`.
 * C'est la seule chose qui les empeche de deriver.
 *
 * --- La forme retenue ----------------------------------------------------
 *
 * **Neuf chiffres, sans indicatif ni zero de tete.** C'est la forme qu'un
 * Guineen dicte, et celle qu'affichent les ecrans.
 */
export function numeroNational(saisi: string): string {
  let chiffres = saisi.replace(/\D/g, '')

  /*
   * On pele de l'exterieur vers l'interieur, et dans cet ordre : le code de
   * sortie international, puis l'indicatif du pays, puis le zero de tete.
   *
   * L'ordre vient d'une epreuve qui a echoue cote site : `00224620000101`,
   * la forme qu'enregistrent les telephones d'avant le « + ». En commencant
   * par l'indicatif, `224` n'etait pas en tete, rien n'etait retire, et le
   * `0` seul laissait `0224620000101` — un troisieme compte pour la meme
   * personne.
   *
   * Chaque retrait exige qu'il reste PLUS de neuf chiffres. Un abonne dont
   * les neuf chiffres commencent par 224 ou par 0 garde donc les siens :
   * lui couper son numero lui ferait perdre son compte, ce qui est pire que
   * l'ambiguite qu'on cherche a lever.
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
 * L'adresse qui identifie le compte, quand la personne n'a pas de courriel.
 *
 * **Doit rester identique a celle des deux clients.** Le domaine est declare
 * dans `shared/identite/numeros.json`, pour qu'il ne s'ecrive pas trois fois.
 */
export function adresseDuCompte(saisi: string): string {
  return `${numeroNational(saisi)}@telephone.eduquali.gn`
}
