window.RT_CONFIG = {
  API_BASE: 'https://reading-task-api.zrasoleymani.workers.dev',
  TASK_VERSION: 'rt-0.1.0',
  // Safety switch: while false, only pilot IDs (P###) can run. Set to true ONLY after the ethics-approved consent text
  // (CONSENT_HTML below) has been pasted in. Main-study IDs (T###/C###) are refused while this is false.
  CONSENT_APPROVED: false,
  // Optional rest screen shown once in the main block, after this many trials (set 0 to switch off).
  BREAK_AFTER: 27,
  RESEARCHER_CONTACT: 'Zahra Soleimani, zrasoleymani@gmail.com',
  CONSENT_HTML:
    '<p>This is a study about reading in English. You will read short sentences on the screen and answer a yes/no question about each one. ' +
    'It takes about 15 minutes.</p>' +
    '<p>Your responses are stored under a participant code. All information is confidential and used for research purposes only.</p>'
};
