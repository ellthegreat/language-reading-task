window.RT_CONFIG = {
  API_BASE: 'https://reading-task-api.zrasoleymani.workers.dev',
  TASK_VERSION: 'rt-0.1.0',
  // Safety switch: while false, only pilot IDs (P###) can run. Set to true ONLY after the ethics-approved consent text
  // (CONSENT_HTML below) has been pasted in. Main-study IDs (T###/C###) are refused while this is false.
  CONSENT_APPROVED: false,
  RESEARCHER_CONTACT: '[researcher contact - to be added]',
  CONSENT_HTML:
    '<p class="rt-banner"><b>DRAFT TEXT - replace with the ethics-approved consent form before the main study.</b></p>' +
    '<p>This is a study about reading in English. You will read short sentences on the screen and answer a yes/no question about each one. ' +
    'The session takes about 15 minutes.</p>' +
    '<p>Taking part is voluntary. You can stop at any time by closing this window, and you can ask for your data to be removed at any time ' +
    'by contacting the researcher with your participant code.</p>' +
    '<p>You will be identified only by a code. No name, email address or phone number is collected. Responses are used for research purposes only.</p>'
};
