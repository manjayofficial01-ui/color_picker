// Open the panel synchronously so Chrome retains the originating user gesture.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'openSidePanel') {
    const windowId = typeof msg.windowId === 'number'
      ? msg.windowId
      : sender.tab && sender.tab.windowId;
    if (typeof windowId !== 'number') {
      sendResponse({ ok: false, error: 'Missing window ID' });
      return;
    }
    chrome.sidePanel.open({ windowId }).then(
      () => sendResponse({ ok: true }),
      error => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (msg.action === 'openFloat') {
    const source = Number.isInteger(msg.sourceWindowId) ? msg.sourceWindowId : chrome.windows.WINDOW_ID_CURRENT;
    chrome.windows.create({
      url: chrome.runtime.getURL(`panel.html?sourceWindowId=${source}`),
      type: 'popup',
      width: 420,
      height: 760,
      focused: true
    }).then(
      () => sendResponse({ ok: true }),
      error => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }
});
