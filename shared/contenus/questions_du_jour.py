"""Les 90 questions du propriétaire (20/12) : 60 questions du jour, 30 en quiz.

Source : « 30 daily questions Africa, humanity, space and health.md », à la
racine du dépôt (90 questions, 3 choix, une explication). Produit :
  * shared/contenus/questions-du-jour.json — la référence lisible ;
  * backend/supabase/migrations/0102_les_questions_du_jour_du_proprietaire.sql.

Les questions 1 à 60 forment la réserve des questions du jour, mélangées une
fois pour toutes (graine fixe) : trois par jour, un tour en vingt jours. Les
questions 61 à 90 deviennent trois quiz publiés de dix questions.
"""
import io, json, os, random, re

RACINE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
SOURCE = os.path.join(RACINE, '30 daily questions Africa, humanity, space and health.md')

texte = io.open(SOURCE, encoding='utf-8').read()
blocs = re.split(r'\n\*\*(\d+)\. ', texte)
questions = []
for i in range(1, len(blocs), 2):
    n, corps = int(blocs[i]), blocs[i + 1]
    enonce = corps.split('**', 1)[0].strip()
    choix = re.findall(r'^- ([A-D])\. (.+)$', corps, re.M)
    m = re.search(r'\*\*Réponse : ([A-D])\.\*\*\s*(.+?)(?:\n\n|\n##|$)', corps, re.S)
    assert enonce and len(choix) == 3 and m, n
    lettres = [c[0] for c in choix]
    questions.append({
        'n': n,
        'question': enonce,
        'reponses': [c[1].strip() for c in choix],
        'juste': lettres.index(m.group(1)),
        'explication': ' '.join(m.group(2).split()),
    })
assert len(questions) == 90 and [q['n'] for q in questions] == list(range(1, 91))

jour = questions[:60]
ordre = list(range(60))
random.Random(20261220).shuffle(ordre)
reserve = [dict(jour[k], rang=r + 1) for r, k in enumerate(ordre)]
quiz = [questions[60 + 10 * s: 70 + 10 * s] for s in range(3)]

with io.open(os.path.join(RACINE, 'shared', 'contenus', 'questions-du-jour.json'), 'w', encoding='utf-8', newline='\n') as f:
    json.dump({
        '_lisezmoi': 'Les 90 questions du propriétaire (20/12) : 60 questions du jour mélangées, 30 en trois quiz. Tiré du fichier .md de la racine par questions_du_jour.py.',
        'questionsDuJour': reserve,
        'quiz': quiz,
    }, f, ensure_ascii=False, indent=1)
    f.write('\n')


def sql(t):
    return "'" + t.replace("'", "''") + "'"


L = ["""-- =============================================================================
-- 0102 — Les questions du jour du propriétaire (20/12)
-- =============================================================================
--
-- 90 questions fournies par le propriétaire (Afrique, humanité, espace, santé),
-- avec leur explication. Les 60 premières, mélangées, forment la réserve des
-- questions du jour : trois par jour, en fenêtre, l'une après l'autre, chacune
-- suivie de son explication. Une bonne réponse rapporte 10 points, la
-- première fois seulement pour une question donnée.
--
-- Les 30 suivantes deviennent trois quiz publiés de dix questions.
--
-- Tiré de shared/contenus/questions-du-jour.json par questions_du_jour.py.
-- =============================================================================

begin;

create table if not exists banque_du_jour (
  id           text primary key,
  rang         integer not null unique check (rang >= 1),
  question     text not null,
  reponses     jsonb not null,
  juste        text not null,
  explication  text not null
);

alter table banque_du_jour enable row level security;

comment on table banque_du_jour is
  'La réserve des questions du jour (0102). La bonne réponse ne sort qu''après '
  'la réponse de l''élève, par le Worker.';

create table if not exists reponses_du_jour (
  user_id      uuid not null references profiles (id) on delete cascade,
  jour         date not null,
  question_id  text not null references banque_du_jour (id) on delete cascade,
  juste        boolean not null,
  repondu_le   timestamptz not null default now(),
  primary key (user_id, jour, question_id)
);

alter table reponses_du_jour enable row level security;

comment on table reponses_du_jour is
  'Les réponses aux questions du jour (0102), trois par jour au plus. Elles '
  'comptent dans la série de la semaine.';
"""]

for q in reserve:
    qid = f"qdj-{q['n']:02d}"
    reps = [{'id': f'{qid}-{"abc"[i]}', 'libelle': r} for i, r in enumerate(q['reponses'])]
    L.append(
        'insert into banque_du_jour (id, rang, question, reponses, juste, explication) values '
        f"({sql(qid)}, {q['rang']}, {sql(q['question'])}, {sql(json.dumps(reps, ensure_ascii=False))}::jsonb, "
        f"{sql(reps[q['juste']]['id'])}, {sql(q['explication'])}) on conflict (id) do nothing;")

L.append('\n-- --- Les trois quiz ---------------------------------------------------------\n')
for s, serie in enumerate(quiz, start=1):
    qz = f'culture-generale-{s}'
    L.append(
        "insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility) values "
        f"({sql(qz)}, null, {sql(f'Afrique, humanité, espace et santé · série {s}')}, 'QA', null, '', 'PUBLISHED', 'PUBLIC') "
        "on conflict (id) do nothing;")
    etapes, reponses = [], []
    for i, q in enumerate(serie, start=1):
        et = f'{qz}-{i:02d}'
        etapes.append(f"({sql(et)}, {sql(qz)}, {i}, 30, {sql(q['question'])})")
        for j, r in enumerate(q['reponses'], start=1):
            reponses.append(f"({sql(f'{et}-{j}')}, {sql(et)}, {j}, {sql(r)}, {'true' if j - 1 == q['juste'] else 'false'})")
    L.append('insert into quiz_steps (id, quiz_id, position, secondes, question) values\n  '
             + ',\n  '.join(etapes) + '\non conflict (id) do nothing;')
    L.append('insert into quiz_answers (id, step_id, position, libelle, correcte) values\n  '
             + ',\n  '.join(reponses) + '\non conflict (id) do nothing;\n')

L.append('commit;\n')
with io.open(os.path.join(RACINE, 'backend', 'supabase', 'migrations', '0102_les_questions_du_jour_du_proprietaire.sql'),
             'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(L))
print('60 questions du jour, 3 quiz de 10 : écrits')
