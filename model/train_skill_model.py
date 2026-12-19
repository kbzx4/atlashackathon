"""Train Crewcast's on-device task classifier (multinomial Naive Bayes, no libraries).

Training phrases are built from verb and object lists for each skill; the test set is
separate hand-written task lines in other wording, so the accuracy is a fair check.
Writes skill_model.js, which the page loads. Run: python3 train_skill_model.py
"""
import json, math, random, re

random.seed(7)
DATA = {
 'research': (['research', 'find out about', 'look up', 'read about', 'collect sources on', 'survey people about', 'interview teachers about', 'study', 'investigate', 'gather facts on', 'explore', 'search articles on', 'list references for', 'compare studies on', 'note key facts about'],
              ['the topic', 'water sensors', 'climate change', 'past projects', 'plastic use', 'canteen queues', 'local history', 'solar panels', 'student stress', 'the problem', 'existing apps', 'recycling habits', 'traffic near school', 'the experiment', 'nutrition']),
 'writing': (['write', 'draft', 'edit', 'proofread', 'rewrite', 'type up', 'summarise', 'write the intro for', 'finish the conclusion of', 'polish', 'review the grammar in', 'compose', 'write captions for', 'correct'],
             ['the report', 'the script', 'the essay', 'the article', 'the abstract', 'the newsletter', 'the explanation chart', 'the project file', 'the speech', 'the blog post', 'the README', 'the research paper', 'the reflection', 'the bibliography', 'the story']),
 'design': (['design', 'make', 'draw', 'sketch', 'decorate', 'lay out', 'create', 'colour', 'style', 'mock up', 'illustrate', 'arrange', 'pick fonts for', 'paint'],
            ['the poster', 'the slides', 'the logo', 'the display board', 'the cover page', 'the brochure', 'the banner', 'the app screens', 'the infographic', 'the ppt', 'the flyer', 'the stall', 'the magazine pages', 'the icons', 'the chart paper']),
 'coding': (['code', 'program', 'build', 'debug', 'deploy', 'fix bugs in', 'test', 'set up', 'write the code for', 'connect', 'host', 'make', 'script', 'integrate'],
            ['the website', 'the app', 'the arduino alarm', 'the login page', 'the python script', 'the database', 'the chatbot', 'the game', 'the api', 'the html page', 'the sensor program', 'the dashboard', 'the backend', 'the github repo', 'the quiz app']),
 'data': (['analyse', 'graph', 'plot', 'tabulate', 'calculate', 'chart', 'enter', 'clean', 'compare', 'summarise the numbers in', 'make a spreadsheet of', 'find the average of', 'visualise', 'count'],
          ['the survey results', 'the readings', 'the data', 'the responses', 'the marks', 'the costs', 'the measurements', 'the statistics', 'the excel sheet', 'the results table', 'the temperature log', 'the poll', 'the sales figures', 'the test scores', 'the percentages']),
 'presenting': (['present', 'rehearse', 'practise', 'record', 'pitch', 'deliver', 'narrate', 'host', 'explain', 'film', 'perform', 'speak in', 'prepare for', 'run through'],
                ['the talk', 'the pitch', 'the demo', 'the viva', 'the speech', 'the video', 'the presentation', 'the assembly announcement', 'the q and a', 'the judges round', 'the stall walkthrough', 'the voiceover', 'the debate', 'the seminar', 'the launch event']),
 'building': (['build', 'assemble', 'make', 'cut', 'glue', 'paint', 'solder', 'wire', 'construct', 'buy', 'craft', 'set up', 'fix', 'mount'],
              ['the model', 'the tank', 'the cardboard frame', 'the circuit', 'the materials', 'the volcano', 'the bridge', 'the robot body', 'the prototype', 'the stand', 'the miniature city', 'the windmill', 'the box', 'the solar car', 'the props']),
}
TEST = [
 ('Look into how other schools handle waste', 'research'), ('Ask 10 classmates what they think', 'research'), ('Find three good sources online', 'research'), ('Background reading on monsoon patterns', 'research'), ('Check what apps already exist', 'research'),
 ('Write up our findings', 'writing'), ('Fix spelling mistakes in the file', 'writing'), ('Draft the opening paragraph', 'writing'), ('Write the thank-you note for judges', 'writing'), ('Make notes into a proper report', 'writing'),
 ('Make it look nice on chart paper', 'design'), ('Design the team t-shirt', 'design'), ('Create slides for the talk', 'design'), ('Choose colours and fonts', 'design'), ('Draw diagrams for the poster', 'design'),
 ('Get the arduino to beep', 'coding'), ('Make the website live', 'coding'), ('Fix the crash on the login screen', 'coding'), ('Write python to read the sensor', 'coding'), ('Put the app on github', 'coding'),
 ('Turn survey answers into a pie chart', 'data'), ('Work out the averages', 'data'), ('Put the readings in excel', 'data'), ('Compare before and after numbers', 'data'), ('Make a graph of the results', 'data'),
 ('Practise the 3 minute talk', 'presenting'), ('Record the demo video', 'presenting'), ('Speak to the judges', 'presenting'), ('Do a dry run in front of the class', 'presenting'), ('Prepare answers for judge questions', 'presenting'),
 ('Buy cardboard and glue', 'building'), ('Put together the model', 'building'), ('Cut the thermocol sheets', 'building'), ('Solder the wires on the board', 'building'), ('Paint the model house', 'building'),
]
STOP = set('a an the of for in on to and with our my we it is be by at from this that into about up out'.split())

def tokens(text):
    w = [t for t in re.findall(r"[a-z]+", text.lower()) if t not in STOP]
    return w + [a + '_' + b for a, b in zip(w, w[1:])]

train = []
for skill, (verbs, objs) in DATA.items():
    for v in verbs:
        for o in random.sample(objs, 6):
            train.append((v + ' ' + o, skill))
skills = list(DATA)
counts = {s: {} for s in skills}; totals = {s: 0 for s in skills}; docs = {s: 0 for s in skills}
vocab = set()
for text, s in train:
    docs[s] += 1
    for t in tokens(text):
        counts[s][t] = counts[s].get(t, 0) + 1; totals[s] += 1; vocab.add(t)
V = len(vocab)
logprior = {s: math.log(docs[s] / len(train)) for s in skills}
loglik = {s: {t: round(math.log((c + 1) / (totals[s] + V)), 3) for t, c in counts[s].items()} for s in skills}
unk = {s: round(math.log(1 / (totals[s] + V)), 3) for s in skills}

def predict(text):
    best, bs = None, -1e9
    for s in skills:
        sc = logprior[s] + sum(loglik[s].get(t, unk[s]) for t in tokens(text) if t in vocab)
        if sc > bs: best, bs = s, sc
    return best

correct = sum(predict(t) == s for t, s in TEST)
acc = correct / len(TEST)
print(f'trained on {len(train)} phrases, vocab {V}; held-out accuracy {correct}/{len(TEST)} = {acc:.0%}')
for t, s in TEST:
    p = predict(t)
    if p != s: print('  miss:', t, '->', p, '(want', s + ')')
model = {'skills': skills, 'logprior': {s: round(v, 4) for s, v in logprior.items()}, 'loglik': loglik, 'unk': unk, 'stop': sorted(STOP), 'trained': len(train), 'heldout': {'n': len(TEST), 'correct': correct}}
with open('../skill_model.js', 'w') as f:
    f.write('/* Crewcast task classifier: multinomial Naive Bayes, trained by model/train_skill_model.py. */\n')
    f.write('self.CREWCAST_SKILL_MODEL = ' + json.dumps(model, separators=(',', ':')) + ';\n')
print('wrote skill_model.js', round(len(json.dumps(model)) / 1024, 1), 'KB')
