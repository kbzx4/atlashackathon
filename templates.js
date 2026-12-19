/* Starter task lists for common school group projects. due is a fraction of the time to the final deadline. */
self.CREWCAST_TEMPLATES = [
  { key: 'science', name: 'Science exhibition model', words: ['science', 'exhibition', 'model', 'experiment', 'project', 'sensor', 'working model'], tasks: [
    ['Research the topic and collect sources', 'research', 5, 0.3],
    ['Plan the model and list materials', 'building', 2, 0.35, [0]],
    ['Build the working model', 'building', 8, 0.8, [1]],
    ['Write the explanation chart text', 'writing', 3, 0.7, [0]],
    ['Design the display board', 'design', 4, 0.85, [3]],
    ['Record readings and make a graph', 'data', 2, 0.85, [2]],
    ['Rehearse the 3-minute explanation', 'presenting', 2, 1, [4, 5]],
  ] },
  { key: 'presentation', name: 'Group presentation or seminar', words: ['presentation', 'seminar', 'slides', 'ppt', 'talk', 'speech'], tasks: [
    ['Split the topic into sections and research', 'research', 4, 0.35],
    ['Write the script', 'writing', 3, 0.6, [0]],
    ['Make the slides', 'design', 4, 0.75, [1]],
    ['Find one chart or statistic per section', 'data', 2, 0.6, [0]],
    ['Two full rehearsals with timing', 'presenting', 3, 1, [2]],
  ] },
  { key: 'magazine', name: 'School magazine or newsletter', words: ['magazine', 'newsletter', 'article', 'editorial', 'journal'], tasks: [
    ['Collect story ideas and interview people', 'research', 4, 0.3],
    ['Write the articles', 'writing', 8, 0.6, [0]],
    ['Edit and proofread', 'writing', 3, 0.75, [1]],
    ['Photos and illustrations', 'design', 4, 0.7],
    ['Page layout', 'design', 5, 0.9, [2, 3]],
    ['Print or publish online', 'coding', 2, 1, [4]],
  ] },
  { key: 'app', name: 'App or website project', words: ['app', 'website', 'web', 'code', 'coding', 'software', 'hackathon', 'game'], tasks: [
    ['Talk to 5 users about the problem', 'research', 3, 0.2],
    ['Sketch the screens', 'design', 3, 0.3, [0]],
    ['Build the main feature', 'coding', 10, 0.7, [1]],
    ['Test with 3 people and fix bugs', 'coding', 4, 0.85, [2]],
    ['Write the project report', 'writing', 4, 0.9],
    ['Make the demo video', 'presenting', 3, 1, [3]],
  ] },
  { key: 'survey', name: 'Survey or field-study report', words: ['survey', 'field', 'study', 'social', 'report', 'questionnaire', 'data', 'geography', 'economics'], tasks: [
    ['Write the questionnaire', 'research', 3, 0.2],
    ['Collect 40 responses', 'research', 5, 0.5, [0]],
    ['Enter data and make charts', 'data', 4, 0.65, [1]],
    ['Write findings and conclusion', 'writing', 5, 0.85, [2]],
    ['Design the cover and layout', 'design', 2, 0.9],
    ['Present to the class', 'presenting', 2, 1, [3, 4]],
  ] },
];
