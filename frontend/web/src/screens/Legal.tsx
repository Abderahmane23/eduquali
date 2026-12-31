import { Link } from 'react-router-dom'

import { Card } from '../components/ui'
import {
  COURRIEL,
  LIEN_COURRIEL,
  NUMEROS,
  lienTelephone,
  numeroAffiche,
} from '../lib/contact'

/*
 * Nous joindre, et ce que nous faisons de vos données.
 *
 * --- Pourquoi ces deux pages ---------------------------------------------
 *
 * Le site demandait un numéro de téléphone, les noms d'élèves mineurs et un
 * paiement, sans dire nulle part qui il était, où le joindre, ni ce qu'il
 * faisait de ces données. C'est la première chose que vérifie un directeur
 * avant de coller la liste de ses élèves dans un formulaire.
 *
 * --- Ce que la page légale dit, et ce qu'elle ne dit pas ------------------
 *
 * Ce que le produit fait réellement, et rien d'autre : chaque phrase sur les
 * données décrit un comportement du code — qui voit la présence, où vit un
 * mot de passe, par où passe un paiement. Elle ne cite aucun prix, et aucun
 * identifiant de société qui ne nous a pas été fourni.
 *
 * C'est un texte standard, à faire relire par un juriste avant qu'il
 * n'engage l'entreprise.
 */

const MISE_A_JOUR = '14 décembre 2026'

export function Contact() {
  return (
    <div className="screen screen--narrow stack stack--loose">
      <h1 className="page-title">Nous joindre</h1>

      <Card>
        <div className="stack">
          <h2 className="carte-titre">Par téléphone</h2>
          <ul className="contact-liste">
            {NUMEROS.map((numero) => (
              <li key={numero}>
                <a className="contact-lien" href={lienTelephone(numero)}>
                  {numeroAffiche(numero)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <Card>
        <div className="stack">
          <h2 className="carte-titre">Par courriel</h2>
          <a className="contact-lien" href={LIEN_COURRIEL}>
            {COURRIEL}
          </a>
        </div>
      </Card>

      <p className="muted">
        EduQuali — Conakry, République de Guinée.{' '}
        <Link to="/mentions-legales">Mentions légales et données personnelles</Link>
      </p>
    </div>
  )
}

export function MentionsLegales() {
  return (
    <article className="screen screen--narrow stack stack--loose legal">
      <header className="stack stack--tight">
        <h1 className="page-title">Mentions légales et données personnelles</h1>
        <p className="muted">Mise à jour le {MISE_A_JOUR}.</p>
      </header>

      <section className="stack">
        <h2 className="carte-titre">Qui édite ce site</h2>
        <p>
          EduQuali est édité à Conakry, en République de Guinée. Pour toute
          question, écrivez à <a href={LIEN_COURRIEL}>{COURRIEL}</a> ou
          appelez l’un de ces numéros :{' '}
          {NUMEROS.map((numero, index) => (
            <span key={numero}>
              <a href={lienTelephone(numero)}>{numeroAffiche(numero)}</a>
              {index < NUMEROS.length - 1 ? ', ' : '.'}
            </span>
          ))}
        </p>
      </section>

      <section className="stack">
        <h2 className="carte-titre">Qui héberge le service</h2>
        <p>
          Le site, l’application et leurs données reposent sur des
          prestataires techniques qui agissent pour notre compte :
        </p>
        <ul>
          <li>Cloudflare : le site, le serveur, les vidéos enregistrées et les documents déposés ;</li>
          <li>Supabase : la base de données et la connexion aux comptes ;</li>
          <li>LiveKit : la vidéo des cours en direct ;</li>
          <li>Resend : l’envoi des courriels ;</li>
          <li>Djomy, avec Orange Money et MTN MoMo : l’encaissement des paiements ;</li>
          <li>Google : l’assistant, pour les questions que vous lui posez.</li>
        </ul>
      </section>

      <section className="stack">
        <h2 className="carte-titre">Conditions d’utilisation</h2>
        <p>
          <strong>Votre compte.</strong> Un compte s’ouvre avec un numéro de
          téléphone et un mot de passe. Il est personnel : vous êtes
          responsable de ce qui est fait avec vos identifiants. Un même
          compte s’ouvre sur trois appareils au plus.
        </p>
        <p>
          {/* Décision du propriétaire, le 31/12 : « leurs contenus sont
              100 % à eux ». L'accueil et la page des cabinets le promettent ;
              cette phrase le tient. */}
          <strong>Ce que vous y publiez.</strong> Vos cours, vos vidéos, vos
          quiz et vos documents restent à vous : le professeur, le formateur
          ou l’établissement qui les publie en garde la propriété. En les
          publiant, vous autorisez EduQuali à les diffuser aux apprenants
          inscrits ou acheteurs, sur le site et dans l’application ; vous
          pouvez les retirer de la vente à tout moment. Une école ou un
          cabinet est responsable des listes d’apprenants et de formateurs
          qu’il saisit.
        </p>
        <p>
          <strong>L’usage attendu.</strong> La présence est comptée pour être
          crue : il est interdit de la fausser, de suivre une séance à la
          place d’un autre, ou de rediffuser un cours ou son enregistrement
          en dehors d’EduQuali.
        </p>
        <p>
          <strong>Les paiements.</strong> Chaque nouveau compte dispose de
          soixante jours d’essai, pendant lesquels toutes les fonctions sont
          ouvertes, l’assistant dans la limite de trois questions par jour.
          Une séance en direct se règle à sa réservation, essai compris, sauf
          si votre école l’inclut dans son abonnement. Ensuite,
          chaque paiement est demandé et validé par vous, sur votre
          téléphone : rien n’est prélevé automatiquement. La part retenue par
          EduQuali sur la vente d’un cours est indiquée au professeur avant
          la mise en vente.
        </p>
        <p>
          <strong>La continuité du service.</strong> Nous faisons le
          nécessaire pour que le service reste disponible, sans pouvoir le
          garantir face à une coupure de réseau ou d’électricité. Une séance
          enregistrée se rattrape sur son enregistrement.
        </p>
        <p>
          <strong>La suspension d’un compte.</strong> Un compte qui fausse la
          présence, usurpe une identité ou porte atteinte à d’autres
          utilisateurs peut être suspendu.
        </p>
      </section>

      <section className="stack">
        <h2 className="carte-titre">Vos données personnelles</h2>
        <p>
          <strong>Ce que nous enregistrons.</strong> Votre nom, votre numéro
          de téléphone, votre rôle, et votre adresse de courriel si vous la
          donnez. Pour un élève : sa classe, ses inscriptions, ses minutes de
          présence et ses réponses pendant les séances. Pour un professeur :
          ses matières, ses cours et les pièces de son dossier (identité,
          diplôme) lorsqu’il demande à être vérifié. Pour une école : ses
          classes, et les noms et numéros des élèves et professeurs qu’elle
          saisit. Pour un paiement : son montant, sa date et la référence de
          l’opérateur.
        </p>
        <p>
          <strong>Pourquoi.</strong> Pour ouvrir votre compte, donner les
          cours, compter la présence, encaisser les paiements et répondre à
          vos demandes. Nous ne vendons pas vos données, et le site ne porte
          ni publicité ni outil de suivi publicitaire.
        </p>
        <p>
          <strong>Qui voit quoi.</strong> Un professeur voit le prénom des
          élèves inscrits à sa séance ; il ne voit un numéro que s’il a
          lui-même saisi l’élève dans sa classe. Une famille voit la
          présence de son propre compte. Une école voit la présence de ses
          élèves dans les séances de ses professeurs, et dans celles-là
          seulement. L’équipe
          d’EduQuali accède aux comptes pour vérifier un dossier ou traiter
          un signalement ; ces consultations sont journalisées.
        </p>
        <p>
          <strong>Ce que nous ne voyons pas.</strong> Votre mot de passe :
          il n’est conservé que sous une forme que personne ne peut relire.
          Vos moyens de paiement : le paiement se valide chez l’opérateur, et
          aucune coordonnée de paiement ne passe par EduQuali.
        </p>
        <p>
          <strong>Les élèves mineurs.</strong> Un élève mineur ouvre son
          compte avec l’accord d’un parent ou d’un tuteur.
        </p>
        <p>
          <strong>Combien de temps.</strong> Vos données sont conservées tant
          que votre compte existe. Lorsque vous demandez sa suppression, nous
          les supprimons, sauf ce que la loi impose de garder, comme la trace
          des paiements.
        </p>
        <p>
          <strong>Vos droits.</strong> Vous pouvez demander à consulter vos
          données, à les faire corriger ou à supprimer votre compte en
          écrivant à <a href={LIEN_COURRIEL}>{COURRIEL}</a>. Nous répondons
          depuis cette adresse.
        </p>
      </section>

      <section className="stack">
        <h2 className="carte-titre">Cookies</h2>
        <p>
          Le site ne dépose aucun cookie publicitaire et ne mesure pas votre
          navigation. Il garde seulement votre session dans votre
          navigateur, pour que vous restiez connecté.
        </p>
      </section>

      <section className="stack">
        <h2 className="carte-titre">Droit applicable</h2>
        <p>
          Ces conditions sont soumises au droit de la République de Guinée.
          Elles peuvent évoluer ; la date en tête de page indique leur
          dernière mise à jour.
        </p>
      </section>

      <p>
        <Link to="/contact">Nous joindre</Link>
      </p>
    </article>
  )
}
