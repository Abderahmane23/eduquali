import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { jourDe, texteDeLaPiece } from './components/FilDeDiscussion'
import { entreesDuCompte } from './components/MenuDuCompte'

/*
 * Le lot 3.5 du 25/12 : les demandes du propriétaire, une par épreuve.
 */
const lire = (chemin: string) => readFileSync(`src/${chemin}`, 'utf-8')

describe('lot 3.5', () => {
  it('L’ŒIL DU MOT DE PASSE, SUR TOUS LES CHAMPS DE MOT DE PASSE', () => {
    const composant = lire('components/MotDePasse.tsx')
    expect(composant).toContain("type={visible ? 'text' : 'password'}")
    expect(composant).toContain("aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}")
    for (const ecran of ['screens/Auth.tsx', 'admin/AdminApp.tsx', 'components/AdresseDeSecours.tsx', 'onboarding/OnboardingFlow.tsx']) {
      const source = lire(ecran)
      expect(source, ecran).toContain('<MotDePasse')
      expect(source, ecran).not.toMatch(/<TextInput\s+type="password"/)
    }
  })

  it('L’INTERRUPTEUR DU CIRCUIT EST SOUS LE GRAND CHIFFRE, ET CONTRASTÉ', () => {
    const tableau = lire('labo/LaboTableau.tsx')
    const ohm = tableau.slice(tableau.indexOf('function LaboOhm('), tableau.indexOf('function ecrireFonction('))
    expect(ohm.indexOf('className="labo__interrupteur"')).toBeGreaterThan(ohm.indexOf('<Lecture'))
    expect(ohm.indexOf('className="labo__interrupteur"')).toBeLessThan(ohm.indexOf('{...REGLAGES_OHM.tension}'))
    const css = lire('styles/app.css')
    expect(css).toMatch(/\.labo__interrupteur \{\s+justify-content: flex-start;\s+border: 2px solid var\(--encre\);/)
    expect(css).toMatch(/\.labo__voyant \{[^}]*width: 44px;[^}]*background: var\(--crayon\);/)
  })

  it('LES LABOS : L’INDICE SOUS LA CONSIGNE, ET UNE ERREUR QUI SE VOIT COMME UNE ERREUR', () => {
    const communs = lire('labo/communs.tsx')
    const consigne = communs.slice(communs.indexOf('export function ConsigneDuDefi'), communs.indexOf('function Indice('))
    expect(consigne).toContain('<Indice key={`${laboId}:${courant.id}`} texte={courant.indice} />')
    expect(communs).toContain("{ouvert ? 'Masquer l’indice' : 'Un indice'}")
    // La chouette ne répète plus l'indice en bas du panneau.
    expect(communs).not.toContain('`Indice : ${courant.indice}`')
    expect(lire('labo/labos/Phrase.tsx')).toContain("<Retour ton={fautes > 0 ? 'ko' : 'neutre'}>")
    expect(lire('labo/labos/Balance.tsx')).toContain("<Retour ton={mot ? 'ko' : 'neutre'}>")
    expect(lire('labo/LaboTableau.tsx')).toContain("<Retour ton={ok ? 'ok' : 'ko'}>")
  })

  it('L’ACCUEIL D’UN COMPTE NEUF : NI BARRE NI MENU', () => {
    expect(lire('App.tsx')).toContain(
      "['/profil/secours', '/profil/essentiel', '/profil/compte-pret', '/profil/completer'].includes(location.pathname)",
    )
  })

  it('LE CLASSEMENT : LE PODIUM SEUL, ET L’ÉLÈVE TOUJOURS VISIBLE', () => {
    const recompenses = lire('components/Recompenses.tsx')
    expect(recompenses).toContain('const podium = donnees.top.slice(0, 3)')
    expect(recompenses).not.toContain('classement__liste')
    expect(recompenses).toContain('const dedans = podium.some((l) => l.moi)')
  })

  it('LE MENU DU COMPTE : NOTIFICATIONS, MESSAGES, PROFIL, ET LA DÉCONNEXION', () => {
    const menu = lire('components/MenuDuCompte.tsx')
    expect(menu).toContain('<span>Se déconnecter</span>')
    expect(entreesDuCompte('TEACHER').map((e) => e.vers)).toContain('/profil')
    expect(entreesDuCompte('INSTITUTION').map((e) => e.vers)).toContain('/olympiades/equipe')
    expect(entreesDuCompte('STUDENT').map((e) => e.vers)).toContain('/seances')
    // Le bouton de la barre latérale ne porte plus le même signe que le menu.
    expect(lire('App.tsx')).toContain('<SidebarSimple size={22} aria-hidden="true" />')
  })

  it('LES MESSAGES : QUI, QUAND, QUOI, SUR TOUTE LA PAGE', () => {
    const fil = lire('components/FilDeDiscussion.tsx')
    expect(fil).toContain("{mien ? 'Vous' : message.authorName}")
    // « Vous » reste dit au lecteur d'écran, caché à l'œil dans ses propres bulles (27/12).
    expect(fil).toContain("className={mien ? 'bubble__author sr-only' : 'bubble__author'}")
    expect(fil).toContain('heure(message.sentAt)')
    expect(fil).toContain("`${TYPES[message.piece.type]} · `")
    expect(jourDe(new Date().toISOString())).toBe('Aujourd’hui')
    expect(jourDe(new Date(Date.now() - 86_400_000).toISOString())).toBe('Hier')
    expect(texteDeLaPiece('FICHIER', 'devoir.pdf')).toBe('Fichier : devoir.pdf')
    expect(texteDeLaPiece('AUDIO')).toBe('Message vocal')
    const css = lire('styles/app.css')
    expect(css).toMatch(/\.screen\.chat \{\s+max-width: none;\s+padding: 0;/)
    expect(css).toMatch(/\.screen\.chat \.chat__room \{\s+border: 0;/)
  })

  it('LE CHAMP D’ENVOI COMME SUR WHATSAPP : EMOJI, TEXTE, ÉPINGLE, PHOTO, PUIS MICRO OU ENVOYER', () => {
    const fil = lire('components/FilDeDiscussion.tsx')
    const champ = fil.slice(fil.indexOf('<form className="chat__compose"'), fil.indexOf('</form>'))
    const rang = (texte: string) => {
      const i = champ.indexOf(texte)
      expect(i, texte).toBeGreaterThan(-1)
      return i
    }
    expect(rang('Ajouter un emoji')).toBeLessThan(rang('aria-label="Votre message"'))
    expect(rang('aria-label="Votre message"')).toBeLessThan(rang('aria-label="Joindre un fichier"'))
    expect(rang('aria-label="Joindre un fichier"')).toBeLessThan(rang('aria-label="Envoyer une photo"'))
    expect(rang('aria-label="Envoyer une photo"')).toBeLessThan(rang('{ecrit ? ('))
    // Le micro, remplacé par « Envoyer » dès qu'on écrit.
    expect(champ).toMatch(/\{ecrit \? \(\s+<button type="submit" className="chat__principal" aria-label="Envoyer">/)
    expect(fil).toContain('aria-label="Enregistrer un message vocal"')
  })

  it('LES OLYMPIADES : L’ÉCOLE CHOISIT DIX ÉLÈVES, À CONAKRY', () => {
    const ecran = lire('screens/MesOlympiades.tsx')
    expect(ecran).toContain('disabled={choix.size !== aChoisir}')
    expect(ecran).toContain('La saison 1 des Olympiades se court à Conakry.')
    expect(ecran).toContain('disabled={!e.compte ||')
    expect(lire('api/server.ts')).toContain("appel<{ inscrite: boolean }>('/olympiades/inscription', { method: 'POST', body: { eleves } })")
  })

  it('LE PANNEAU : LES FICHES, LES DOCUMENTS LUS AVANT DE VÉRIFIER, LES VIDÉOS À VALIDER', () => {
    const fiches = lire('admin/Fiches.tsx')
    for (const ecran of ['FicheProfesseur', 'FicheEcole', 'Eleves', 'FicheEleve', 'Videos', 'FicheVideo', 'FicheDirect']) {
      expect(fiches).toContain(`export function ${ecran}()`)
    }
    expect(fiches).toContain('<Button disabled={!peutVerifier} onClick={() => setDecision(\'VERIFIED\')}>')
    expect(fiches).toContain('Valider et publier')
    expect(fiches).toContain('<FicheDuCompte id={p.userId}')
    expect(lire('admin/Dossiers.tsx')).toContain('to={`/dossiers/${dossier.teacherId}`}')
    expect(lire('admin/Ecoles.tsx')).toContain('to={`/ecoles/${ecole.id}`}')
    expect(lire('screens/Ecole.tsx')).toContain('<DocumentsDeLEcole />')
    expect(lire('screens/CourseStudio.tsx')).toContain("EN_REVUE: { texte: 'en attente de validation', ton: 'attente' },")
  })
})
