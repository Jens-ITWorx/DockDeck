/* global chrome, window */

chrome.storage.sync
  .get({ dockdeckUrl: "http://127.0.0.1:1218/" })
  .then(({ dockdeckUrl }) => window.location.replace(dockdeckUrl));
