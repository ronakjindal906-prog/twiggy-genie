# Getting started

## 1. Run the workspace

Open PowerShell and run

~~~powershell
Set-Location "C:\Users\Ronak\Documents\Codex\2026-12-26\le\outputs\twiggy-genie"
node --version
npm install
npm start
~~~

Node.js 22 or later is required. Open http://127.0.0.1:3000 in your browser. Keep PowerShell open while using the app. Press Ctrl+C to stop it.

## 2. Try the experience

1. Browse the illustrated dishes and change the cuisine filter.
2. Add a dish and review the checkout preview.
3. Ask Genie to make it two, then confirm with yes.
4. Watch the delivery timeline advance.
5. Try “my usual” to repeat the previous order.
6. Open demo preferences to change city, diet, allergens and budget. Saving resets the demo.

## 3. Run the checks

In a second PowerShell window, open the same folder and run

~~~powershell
npm test
npm run eval
~~~

Review `eval-results.json` for individual cases.

## 4. Before submitting

The current build is a local prototype. Accounts and per-user workspaces exist locally in memory. The eval-token contract, real MCP client validation, persistent storage and a working deployment remain outstanding. These are not complete. Do not submit the local URL as a live link.

The brief gives a submission deadline of 27 December at 11:59 PM IST. After the required work is complete, verify the deployed experience, prepare the public repository and rehearse the walkthrough using the architecture and evaluation report.
