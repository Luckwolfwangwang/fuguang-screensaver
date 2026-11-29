'use strict';

// Every test file registers itself on the built-in node:test runner; running
// them in one process avoids child-process spawns that some Windows sandboxes
// deny with EPERM. main.test.js drives src/main.js against a fake electron
// module, so it runs last and shuts the fake app down when it is done.
require('./schedule.test');
require('./weather.test');
require('./settings.test');
require('./plan.test');
require('./main.test');
