"""Le contenu de la saison 1 : JSON de référence + migration 0098 + contrôles."""
import collections, datetime, hashlib, io, json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from examens import EXAMENS  # noqa: E402
from epreuves import BAC, BAC_MATIERES, BEPC, BEPC_MATIERES  # noqa: E402

RACINE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')) + '/'
NIVEAU = {'BEPC': 'lvl_10', 'BAC': 'lvl_terminale'}
DEBUT = datetime.date(2027, 1, 11)

# --- Contrôles -----------------------------------------------------------------
vues = set()
places = collections.Counter()


def equilibrer(q):
    """Place la bonne réponse à une position tirée du texte de la question :
    les quatre positions sont également probables, et le tirage est le même
    à chaque génération. Une rotation garde l'ordre des réponses."""
    enonce, reponses, juste = q
    cible = int(hashlib.md5(enonce.encode('utf-8')).hexdigest(), 16) % 4
    decalage = (cible - juste) % 4
    tournees = reponses[-decalage:] + reponses[:-decalage] if decalage else list(reponses)
    assert tournees[cible] == reponses[juste]
    return (enonce, tournees, cible)


def verifier(q, ou):
    enonce, reponses, juste = q
    assert len(reponses) == 4, (ou, enonce)
    assert len(set(reponses)) == 4, (ou, 'réponses en double', enonce)
    assert 0 <= juste < 4, (ou, enonce)
    assert 1 <= len(enonce) <= 500 and all(1 <= len(r) <= 200 for r in reponses), (ou, enonce)
    assert enonce not in vues, (ou, 'question en double', enonce)
    vues.add(enonce)
    places[juste] += 1


examens = []
for e in EXAMENS:
    e['questions'] = [equilibrer(q) for q in e['questions']]
    assert len(e['questions']) == 10, e['id']
    for q in e['questions']:
        verifier(q, e['id'])
    examens.append({
        'id': e['id'], 'examen': e['examen'], 'matiere': e['matiere'], 'nom': e['nom'],
        'dureeMinutes': e['duree'],
        'titre': f"{e['nom']} · examen blanc du {e['examen']}",
        'questions': [{'question': q[0], 'reponses': q[1], 'juste': q[2]} for q in e['questions']],
    })

epreuves = []
for examen, matieres, banque in (('BEPC', BEPC_MATIERES, BEPC), ('BAC', BAC_MATIERES, BAC)):
    for semaine in range(1, 21):
        matiere, nom = matieres[(semaine - 1) % 5]
        serie = [equilibrer(q) for q in banque[matiere][(semaine - 1) // 5]]
        assert len(serie) == 5, (examen, semaine)
        for q in serie:
            verifier(q, f'{examen} semaine {semaine}')
        lundi = DEBUT + datetime.timedelta(days=7 * (semaine - 1))
        epreuves.append({
            'id': f"olympiades-s1-{examen.lower()}-{semaine:02d}",
            'semaine': lundi.isoformat(), 'numero': semaine, 'examen': examen,
            'matiere': matiere, 'nom': nom,
            'titre': f'Olympiades, semaine {semaine} : {nom}',
            'questions': [{'question': q[0], 'reponses': q[1], 'juste': q[2]} for q in serie],
        })

assert len(epreuves) == 40 and epreuves[-1]['semaine'] == '2027-05-24'
total = sum(len(x['questions']) for x in examens + epreuves)
print(f'{len(examens)} examens, {len(epreuves)} épreuves, {total} questions')
print('place de la bonne réponse :', dict(sorted(places.items())))

# --- Le fichier de référence -----------------------------------------------------
os.makedirs(RACINE + 'shared/contenus', exist_ok=True)
with io.open(RACINE + 'shared/contenus/saison-1.json', 'w', encoding='utf-8', newline='\n') as f:
    json.dump({
        '_lisezmoi': (
            'Contenu de la saison 1 (20/12/2026) : examens blancs et épreuves des Olympiades. '
            'Rédigé par l’assistant, À RELIRE par un professeur avant publication. Ce ne sont '
            'pas des sujets officiels. La migration 0098 en est tirée par generer.py.'
        ),
        'examensBlancs': examens,
        'olympiades': {'saison': 'saison-1', 'epreuves': epreuves},
    }, f, ensure_ascii=False, indent=1)
    f.write('\n')

# --- La migration ------------------------------------------------------------------


def sql(texte):
    return "'" + texte.replace("'", "''") + "'"


lignes = ["""-- =============================================================================
-- 0098 — Le contenu de la saison 1 : examens blancs et épreuves (20/12)
-- =============================================================================
--
-- 8 examens blancs de 10 questions (BEPC et BAC) et 40 épreuves de 5 questions
-- (20 semaines des Olympiades, BEPC et BAC). Tiré de shared/contenus/saison-1.json.
--
-- **Rien n'est publié.** Tout arrive HIDDEN et PRIVATE : un professeur relit
-- dans le back-office (« Contenus à relire »), puis l'équipe publie. Ce ne
-- sont pas des sujets officiels, et aucun titre ne le prétend.
--
-- Les épreuves sont programmées dès maintenant ; une épreuve non publiée ne
-- s'affiche pas chez l'élève (0097 et la route /olympiades/moi).
-- =============================================================================

begin;
"""]


def quiz(id_, titre, matiere, examen_niveau, examen_blanc, duree, questions, secondes):
    lignes.append(
        'insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values '
        f"({sql(id_)}, null, {sql(titre)}, 'QA', {sql(matiere)}, {sql(NIVEAU[examen_niveau])}, 'HIDDEN', 'PRIVATE', "
        f"{sql(examen_blanc) if examen_blanc else 'null'}, {duree if duree else 'null'}) on conflict (id) do nothing;")
    etapes, reponses = [], []
    for i, q in enumerate(questions, start=1):
        etape = f'{id_}-{i:02d}'
        etapes.append(f"({sql(etape)}, {sql(id_)}, {i}, {secondes}, {sql(q['question'])})")
        for j, r in enumerate(q['reponses'], start=1):
            reponses.append(f"({sql(f'{etape}-{j}')}, {sql(etape)}, {j}, {sql(r)}, {'true' if j - 1 == q['juste'] else 'false'})")
    lignes.append('insert into quiz_steps (id, quiz_id, position, secondes, question) values\n  '
                  + ',\n  '.join(etapes) + '\non conflict (id) do nothing;')
    lignes.append('insert into quiz_answers (id, step_id, position, libelle, correcte) values\n  '
                  + ',\n  '.join(reponses) + '\non conflict (id) do nothing;\n')


lignes.append('-- --- Les examens blancs ---------------------------------------------------\n')
for e in examens:
    quiz(e['id'], e['titre'], e['matiere'], e['examen'], e['examen'], e['dureeMinutes'], e['questions'], 60)

lignes.append('-- --- Les épreuves des Olympiades ------------------------------------------\n')
for p in epreuves:
    quiz(p['id'], p['titre'], p['matiere'], p['examen'], None, None, p['questions'], 60)

lignes.append('insert into olympiades_epreuves (saison_id, semaine, examen, quiz_id) values\n  '
              + ',\n  '.join(f"('saison-1', {sql(p['semaine'])}, {sql(p['examen'])}, {sql(p['id'])})" for p in epreuves)
              + '\non conflict (saison_id, semaine, examen) do nothing;\n')
lignes.append('commit;\n')

with io.open(RACINE + 'backend/supabase/migrations/0098_contenu_de_la_saison_1.sql', 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(lignes))
print('migration écrite')
